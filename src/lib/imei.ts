/** IMEI rules shared by the sale wizard and its tests. */
export const cleanImei = (v: string) => v.replace(/\D/g, "").slice(0, 16);
export const imeiOk = (v: string) => /^\d{14,16}$/.test(v);
/** IMEI 2 is optional: empty is fine, otherwise it must be a full IMEI. */
export const imei2Ok = (v: string) => v === "" || imeiOk(v);
