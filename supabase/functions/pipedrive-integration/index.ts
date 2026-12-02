import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!bearer) return reply(401, { error: "سجّل الدخول أولاً." });
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply(500, { error: "إعدادات Supabase غير مكتملة." });

  const userClient = createClient(url, anon, { global: { headers: { Authorization: "Bearer " + bearer } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await userClient.auth.getUser(bearer);
  if (authError || !user) return reply(401, { error: "جلسة الدخول غير صالحة." });
  const { data: activeProfile, error: activeProfileError } = await userClient.from("profiles").select("is_active").eq("id", user.id).maybeSingle();
  if (activeProfileError || !activeProfile?.is_active) return reply(403, { error: "حسابك غير مفعل. تواصل مع المدير." });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply(400, { error: "طلب غير صالح." }); }
  const action = String(body.action || "config");
  const { data: roles, error: roleError } = await userClient.from("user_roles").select("role").eq("user_id", user.id);
  if (roleError) return reply(403, { error: "تعذر التحقق من صلاحيات الحساب." });
  const isAdmin = (roles || []).some((r: { role: string }) => r.role === "admin");
  const isCreateAction = action === "createPerson" || action === "createOrganization" || action === "createShortContact";
  if (!isAdmin && !isCreateAction) return reply(403, { error: "إدارة اتصال Pipedrive متاحة لمدير النظام فقط." });
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  async function getSaved() {
    const { data, error } = await admin.from("pipedrive_settings").select("api_token,company_name,company_domain,is_connected,updated_at,last_synced_at,synced_people_count,synced_organization_count").eq("id", true).maybeSingle();
    if (error) throw error;
    return data;
  }
  async function testToken(apiToken: string) {
    const response = await fetch("https://api.pipedrive.com/v1/users/me?api_token=" + encodeURIComponent(apiToken), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.success !== true || !payload?.data?.id) {
      const message = payload?.error || payload?.error_info || "تعذر التحقق من مفتاح Pipedrive.";
      throw new Error(response.status === 401 || response.status === 403 ? "مفتاح API غير صحيح أو منتهي الصلاحية." : String(message));
    }
    return { name: payload.data.name || payload.data.email || "Pipedrive", company: payload.data.company_name || payload.data.company_id?.name || "", domain: payload.data.company_domain || payload.data.company_id?.domain || "" };
  }
  function firstValue(value: unknown): string | null {
    if (Array.isArray(value)) {
      const primary = value.find((x: any) => x?.primary && x?.value);
      const selected = primary || value.find((x: any) => x?.value);
      return selected?.value ? String(selected.value) : null;
    }
    if (value && typeof value === "object" && "value" in value) return String((value as any).value || "") || null;
    return value === null || value === undefined || value === "" ? null : String(value);
  }
  function allValues(value: unknown): string | null {
    if (Array.isArray(value)) {
      const values = value.map((x: any) => x?.value).filter((x: unknown) => x !== null && x !== undefined && String(x).trim() !== "").map(String);
      return values.length ? [...new Set(values)].join(" / ") : null;
    }
    return firstValue(value);
  }
  async function fetchCollection(kind: "persons" | "organizations", apiToken: string) {
    const records: any[] = [];
    let start = 0;
    for (let page = 0; page < 200; page++) {
      const endpoint = "https://api.pipedrive.com/v1/" + kind + "?start=" + start + "&limit=500&api_token=" + encodeURIComponent(apiToken);
      const response = await fetch(endpoint, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload?.success !== true) throw new Error(payload?.error || payload?.error_info || "تعذر جلب " + kind + " من Pipedrive.");
      const rows = Array.isArray(payload.data) ? payload.data : [];
      records.push(...rows);
      const pagination = payload.additional_data?.pagination;
      if (!pagination?.more_items_in_collection || typeof pagination.next_start !== "number") break;
      start = pagination.next_start;
    }
    return records;
  }
  async function upsertChunks(table: string, rows: any[]) {
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await admin.from(table).upsert(rows.slice(i, i + 200), { onConflict: "external_id" });
      if (error) throw error;
    }
  }

  try {
    if (action === "config") {
      const saved = await getSaved();
      return reply(200, { configured: !!saved?.api_token, connected: !!saved?.is_connected, companyName: saved?.company_name || "", companyDomain: saved?.company_domain || "", updatedAt: saved?.updated_at || null, lastSyncedAt: saved?.last_synced_at || null, peopleCount: saved?.synced_people_count || 0, organizationCount: saved?.synced_organization_count || 0 });
    }
    if (action === "createShortContact") {
      const allowedPrefixes = ["TK", "EGY", "DXB"];
      const prefix = String(body.prefix || "").trim().toUpperCase();
      const phone = String(body.phone || "").trim();
      if (!allowedPrefixes.includes(prefix)) return reply(400, { error: "Choose TK, EGY, or DXB." });
      if (!phone || phone.replace(/\\D/g, "").length < 5) return reply(400, { error: "Enter a valid phone number." });
      const saved = await getSaved();
      if (!saved?.api_token || !saved.is_connected) return reply(400, { error: "Pipedrive is not connected. Contact your administrator." });
      const searchUrl = "https://api.pipedrive.com/v1/persons/search?term=" + encodeURIComponent(prefix) + "&fields=name&exact_match=false&limit=100&api_token=" + encodeURIComponent(saved.api_token);
      const searchResponse = await fetch(searchUrl, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
      const searchPayload = await searchResponse.json().catch(() => ({}));
      if (!searchResponse.ok || searchPayload?.success !== true) throw new Error(searchPayload?.error || searchPayload?.error_info || "Could not check existing contact names in Pipedrive.");
      const found = Array.isArray(searchPayload?.data?.items) ? searchPayload.data.items : [];
      const existingNames = new Set(found.map((entry: any) => String(entry?.item?.name || entry?.name || "").trim().toUpperCase()));
      let contactName = prefix;
      if (existingNames.has(prefix)) {
        let suffix = 1;
        while (existingNames.has(prefix + suffix)) suffix++;
        contactName = prefix + suffix;
      }
      const createResponse = await fetch("https://api.pipedrive.com/v1/persons?api_token=" + encodeURIComponent(saved.api_token), {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ name: contactName, phone: [{ value: phone, primary: true, label: "work" }] }),
        signal: AbortSignal.timeout(20000)
      });
      const createPayload = await createResponse.json().catch(() => ({}));
      if (!createResponse.ok || createPayload?.success !== true || !createPayload?.data?.id) {
        throw new Error(createPayload?.error || createPayload?.error_info || "Could not create the contact in Pipedrive.");
      }
      const remote = createPayload.data;
      const syncedAt = new Date().toISOString();
      const { error: cacheError } = await admin.from("pipedrive_people").upsert({
        external_id: String(remote.id), name: String(remote.name || contactName),
        first_name: remote.first_name || null, last_name: remote.last_name || null,
        phone, email: null, organization_external_id: null, organization_name: null,
        raw_data: remote, synced_at: syncedAt
      }, { onConflict: "external_id" });
      if (cacheError) console.warn("Pipedrive contact created but local directory cache failed:", cacheError.message);
      return reply(200, { success: true, contactName: String(remote.name || contactName), externalId: String(remote.id), phone });
    }
    if (action === "test" || action === "save") {
      const supplied = String(body.apiToken || "").trim();
      const saved = supplied ? null : await getSaved();
      const apiToken = supplied || saved?.api_token || "";
      if (!apiToken) return reply(400, { error: "أدخل Pipedrive API Token أولاً." });
      const account = await testToken(apiToken);
      if (action === "test") return reply(200, { success: true, account });
      const { error } = await admin.from("pipedrive_settings").upsert({ id: true, api_token: apiToken, company_name: account.company || account.name, company_domain: account.domain, is_connected: true, updated_at: new Date().toISOString() }, { onConflict: "id" });
      if (error) throw error;
      return reply(200, { success: true, account });
    }
    if (action === "createPerson" || action === "createOrganization") {
      const saved = await getSaved();
      if (!saved?.api_token || !saved.is_connected) return reply(200, { success: true, skipped: true, reason: "Pipedrive is not connected." });
      const isPerson = action === "createPerson";
      const name = String(body.name || "").trim();
      if (!name) return reply(400, { error: "الاسم مطلوب لإضافة السجل إلى Pipedrive." });
      const phone = String(body.phone || "").trim();
      const email = String(body.email || "").trim();
      const address = String(body.address || "").trim();
      const fields: Record<string, unknown> = { name };
      if (isPerson && phone) fields.phone = [{ value: phone, primary: true, label: "work" }];
      if (isPerson && email) fields.email = [{ value: email, primary: true, label: "work" }];
      if (isPerson) {
        const dateOfBirth = String(body.dateOfBirth || "").trim();
        const passportExpiryDate = String(body.passportExpiryDate || "").trim();
        if (dateOfBirth || passportExpiryDate) {
          const fieldResponse = await fetch("https://api.pipedrive.com/v1/personFields?api_token=" + encodeURIComponent(saved.api_token), {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(15000)
          });
          const fieldPayload = await fieldResponse.json().catch(() => ({}));
          if (!fieldResponse.ok || fieldPayload?.success !== true) {
            throw new Error(fieldPayload?.error || fieldPayload?.error_info || "Could not load Pipedrive person fields.");
          }
          const personFields = Array.isArray(fieldPayload.data) ? fieldPayload.data : [];
          const normalize = (value: unknown) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
          const findField = (aliases: string[]) => personFields.find((field: any) => {
            const labels = [field.name, field.field_name, field.label].map(normalize);
            return labels.some((label: string) => aliases.includes(label));
          });
          const birthField = findField(["date of birth", "birth date", "dob"]);
          const expiryField = findField(["expire date", "passport expiry", "passport expiry date", "passport expiration", "passport expiration date"]);
          if (dateOfBirth && birthField?.key) fields[birthField.key] = dateOfBirth;
          if (passportExpiryDate && expiryField?.key) fields[expiryField.key] = passportExpiryDate;
          if (dateOfBirth && !birthField?.key) console.warn("Pipedrive Date of Birth person field was not found.");
          if (passportExpiryDate && !expiryField?.key) console.warn("Pipedrive Passport Expiry person field was not found.");
        }
      }
      if (!isPerson && address) fields.address = address;
      const endpoint = isPerson ? "persons" : "organizations";
      const response = await fetch("https://api.pipedrive.com/v1/" + endpoint + "?api_token=" + encodeURIComponent(saved.api_token), {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(fields),
        signal: AbortSignal.timeout(20000)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload?.success !== true || !payload?.data?.id) {
        throw new Error(payload?.error || payload?.error_info || "تعذرت إضافة السجل إلى Pipedrive.");
      }
      const remote = payload.data;
      const syncedAt = new Date().toISOString();
      if (isPerson) {
        const { error } = await admin.from("pipedrive_people").upsert({
          external_id: String(remote.id), name: String(remote.name || name),
          first_name: remote.first_name || null, last_name: remote.last_name || null,
          phone: phone || null, email: email || null,
          organization_external_id: null, organization_name: null,
          raw_data: remote, synced_at: syncedAt
        }, { onConflict: "external_id" });
        if (error) throw error;
      } else {
        const { error } = await admin.from("pipedrive_organizations").upsert({
          external_id: String(remote.id), name: String(remote.name || name),
          phone: phone || null, address: address || null,
          website: remote.website || null, raw_data: remote, synced_at: syncedAt
        }, { onConflict: "external_id" });
        if (error) throw error;
      }
      return reply(200, { success: true, externalId: String(remote.id), kind: endpoint });
    }
    if (action === "sync") {
      const saved = await getSaved();
      if (!saved?.api_token || !saved.is_connected) return reply(400, { error: "اربط حساب Pipedrive أولاً من الإعدادات." });
      const [organizations, persons] = await Promise.all([fetchCollection("organizations", saved.api_token), fetchCollection("persons", saved.api_token)]);
      const syncedAt = new Date().toISOString();
      const organizationRows = organizations.filter(x => x?.id !== undefined && x?.name).map(x => ({
        external_id: String(x.id), name: String(x.name), phone: allValues(x.phone) || allValues(x.phone_numbers),
        address: firstValue(x.address) || firstValue(x.address_formatted_address), website: firstValue(x.website),
        raw_data: x, synced_at: syncedAt
      }));
      const organizationNames = new Map(organizationRows.map(x => [x.external_id, x.name]));
      const peopleRows = persons.filter(x => x?.id !== undefined).map(x => {
        const orgId = x.org_id?.value ?? x.org_id?.id ?? null;
        const name = String(x.name || [x.first_name, x.last_name].filter(Boolean).join(" ") || "Unnamed");
        return { external_id: String(x.id), name, first_name: x.first_name || null, last_name: x.last_name || null, phone: allValues(x.phone), email: allValues(x.email), organization_external_id: orgId === null ? null : String(orgId), organization_name: x.org_id?.name || (orgId === null ? null : organizationNames.get(String(orgId)) || null), raw_data: x, synced_at: syncedAt };
      });
      await upsertChunks("pipedrive_organizations", organizationRows);
      await upsertChunks("pipedrive_people", peopleRows);
      const { error } = await admin.from("pipedrive_settings").update({ last_synced_at: syncedAt, synced_people_count: peopleRows.length, synced_organization_count: organizationRows.length, updated_at: syncedAt }).eq("id", true);
      if (error) throw error;
      return reply(200, { success: true, peopleCount: peopleRows.length, organizationCount: organizationRows.length, syncedAt });
    }
    if (action === "disconnect") {
      const { error } = await admin.from("pipedrive_settings").delete().eq("id", true);
      if (error) throw error;
      return reply(200, { success: true, connected: false });
    }
    return reply(400, { error: "إجراء غير معروف." });
  } catch (error) {
    return reply(400, { error: error instanceof Error ? error.message : "حدث خطأ أثناء الاتصال بـ Pipedrive." });
  }
});
