// Auth: satu-satunya pemanggilan endpoint akun dari halaman.
import { api } from "@/lib/api-client";

/** User yang sedang login (null bila sesi habis). */
export async function getMe() {
  const me = await api.auth.me();
  return me?.user || null;
}