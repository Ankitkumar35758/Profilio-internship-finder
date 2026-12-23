// Loads the Supabase library
import { createClient } from "@supabase/supabase-js";

// Connects the website to your database. This publishable key is safe to be public.
export const supabase = createClient(
  "https://ogxlgkjbtfgxtkqvdqlf.supabase.co",
  "sb_publishable_ZENzTyTPLY_dvppybU3vfw_iReM2FLF",
);
