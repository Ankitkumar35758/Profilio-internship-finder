import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";

const uid = async () => (await supabase.auth.getSession()).data.session?.user.id;
const when = (d: string) => new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export async function loadInbox() {
  const me = await uid();
  if (!me) return null;
  const [b, c, n] = await Promise.all([
    supabase.from("bookmarks").select("opportunity_id"),
    supabase.from("conversations").select("id, company_id, company:profiles!conversations_company_id_fkey(name), student:profiles!conversations_student_id_fkey(name), messages(id, body, sender_id, created_at)").order("created_at", { referencedTable: "messages" }),
    supabase.from("notifications").select("*").order("created_at", { ascending: false }),
  ]);
  return {
    bookmarks: (b.data ?? []).map((r: any) => r.opportunity_id as string),
    conversations: (c.data ?? []).map((r: any) => {
      const other = (r.company_id === me ? r.student?.name : r.company?.name) || "User";
      return { id: r.id as string, company: other as string, recruiter: other as string, online: false,
        messages: r.messages.map((m: any) => ({ id: m.id, text: m.body, from: (m.sender_id === me ? "me" : "them") as "me" | "them", time: when(m.created_at) })) };
    }),
    notifications: (n.data ?? []).map((r: any) => ({ id: r.id, type: r.type, title: r.title, description: r.description, timestamp: when(r.created_at), unread: r.unread })),
  };
}

export async function saveBookmarks(before: string[], after: string[]) {
  const me = await uid();
  for (const id of after.filter((x) => !before.includes(x))) await supabase.from("bookmarks").insert({ opportunity_id: id });
  for (const id of before.filter((x) => !after.includes(x))) await supabase.from("bookmarks").delete().eq("student_id", me!).eq("opportunity_id", id);
}

export async function saveMessages(list: { id: string; messages: { id: string; text: string }[] }[]) {
  for (const c of list) for (const m of c.messages.filter((x) => /^m\d+$/.test(x.id)))
    await supabase.from("messages").insert({ conversation_id: c.id, body: m.text });
}

export async function logout() {
  await supabase.auth.signOut();
  Object.keys(localStorage).filter((k) => k.startsWith("profilio-")).forEach((k) => localStorage.removeItem(k));
  window.location.href = import.meta.env.BASE_URL;
}

export function Students({ onChat }: { onChat: () => Promise<void> }) {
  const [, setLocation] = useLocation();
  const [rows, setRows] = useState<any[]>([]);
  const [open, setOpen] = useState("");
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("Loading…");
  useEffect(() => {
    supabase.from("profiles").select("*, projects(*)").eq("kind", "student").then(({ data, error }) => {
      setRows(data ?? []);
      setNote(error ? error.message : data?.length ? "" : "No students yet. Log in with a company account to see them.");
    });
  }, []);
  const view = async (id: string) => { setOpen(id); await supabase.from("profile_views").insert({ student_id: id }); };
  const message = async (id: string) => {
    const me = await uid();
    if (!me) { setLocation("/signup"); return; }
    const found = await supabase.from("conversations").select("id").eq("company_id", me).eq("student_id", id).maybeSingle();
    let chat = found.data?.id;
    if (!chat) {
      const made = await supabase.from("conversations").insert({ student_id: id }).select("id").single();
      if (made.error) { setNote(made.error.message); return; }
      chat = made.data.id;
      await supabase.from("messages").insert({ conversation_id: chat, body: "Hi, we liked your profile and would love to talk." });
    }
    await onChat();
    setLocation("/messages");
  };
  const shown = rows.filter((r) => [r.name, r.field, r.city, r.course, ...r.skills].join(" ").toLowerCase().includes(search.toLowerCase()));
  const button = "rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-bold text-white";
  return <main className="mx-auto min-h-screen max-w-3xl px-5 py-8 text-[#1B4332]">
    <div className="flex flex-wrap gap-4 text-sm font-bold"><button onClick={() => setLocation("/company/post")}>Post internship</button><button onClick={() => setLocation("/messages")}>Messages</button><button onClick={logout}>Log out</button></div>
    <h1 className="mt-6 text-3xl font-extrabold">Browse students</h1>
    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search skill, city or course" className="mt-4 w-full rounded-xl border p-3" />
    <p className="mt-3 text-sm">{note}</p>
    {shown.map((r) => <article key={r.id} className="mt-4 rounded-2xl border bg-white p-5">
      <h2 className="text-lg font-bold">{r.name}</h2>
      <p className="text-sm">{[r.field, r.course, r.city].filter(Boolean).join(" · ")}</p>
      <p className="mt-2 text-sm">{r.skills.join(", ")}</p>
      <div className="mt-3 flex gap-2"><button className={button} onClick={() => view(r.id)}>View work</button>{r.allow_messages && <button className={button} onClick={() => message(r.id)}>Message</button>}</div>
      {open === r.id && <div className="mt-3 text-sm"><p>{r.bio}</p>{r.projects.map((p: any) => <p key={p.id} className="mt-2"><b>{p.title}</b>: {p.description} {/^https?:/.test(p.external_link) && <a className="underline" href={p.external_link} target="_blank" rel="noreferrer">Link</a>}</p>)}</div>}
    </article>)}
  </main>;
}
