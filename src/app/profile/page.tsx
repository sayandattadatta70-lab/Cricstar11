import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/supabase/server";

async function rename(formData: FormData) {
  "use server";
  const name = String(formData.get("display_name") ?? "").trim().slice(0, 40);
  if (!name) return;
  const { supabase, user } = await getSessionUser();
  if (!user) return;
  await supabase.from("profiles").update({ display_name: name }).eq("id", user.id);
  revalidatePath("/", "layout");
}

export default async function Profile() {
  const { profile } = await getSessionUser();
  return (
    <div className="mx-auto max-w-xl px-5 py-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Profile</h1>
      <div className="card mt-6 p-6">
        <p className="text-sm text-ink-2">Signed in with Google as</p>
        <p className="font-semibold">{profile?.email}</p>
        <form action={rename} className="mt-6 flex flex-col gap-2">
          <label htmlFor="dn" className="text-sm text-ink-2">Display name (shown on leaderboards)</label>
          <div className="flex gap-2">
            <input id="dn" name="display_name" defaultValue={profile?.display_name ?? ""} maxLength={40} required
              className="flex-1 rounded-xl border border-line bg-bg-2 px-3 py-2 outline-none focus:border-cyan" />
            <button className="btn btn-gold">Save</button>
          </div>
        </form>
        <form action="/auth/signout" method="post" className="mt-8">
          <button className="btn btn-ghost w-full">Sign out</button>
        </form>
      </div>
    </div>
  );
}
