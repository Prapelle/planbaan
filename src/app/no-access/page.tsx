import Link from "next/link";
import { signOut } from "@/auth";
import { getEnv, controlDb } from "@/lib/d1";
import { getProjectBySlug, projectsOfEmail } from "@/lib/control";
import { projectUrl, sessionEmail } from "@/lib/context";

const MSG: Record<string, string> = {
  no_access: "อีเมลนี้ไม่ได้เป็นสมาชิกของโครงการนี้",
  project_closed: "โครงการนี้ปิดการใช้งานแล้ว",
  not_staff: "หน้านี้สำหรับทีม PlanBaan เท่านั้น",
};

/**
 * บอกให้ชัดว่าล็อกอินด้วยอีเมลไหน พยายามเข้าโครงการไหน และเป็นสมาชิกโครงการไหนอยู่บ้าง
 * (กรณีที่พบบ่อย: มีหลายบัญชี Google แล้วเลือกผิด หรือเครื่องเดียวกันเคยเปิดโครงการอื่นไว้)
 */
export default async function NoAccess({ searchParams }: { searchParams: Promise<{ reason?: string; p?: string }> }) {
  const { reason, p } = await searchParams;
  const email = await sessionEmail();
  const control = controlDb(await getEnv());
  const [tried, mine] = await Promise.all([
    p ? getProjectBySlug(control, p) : Promise.resolve(null),
    email ? projectsOfEmail(control, email) : Promise.resolve([]),
  ]);
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-bold">เข้าไม่ได้</h1>
      <p className="text-slate-700">{MSG[reason ?? ""] ?? MSG.no_access}{tried ? <> (<b>{tried.name}</b>)</> : null}</p>
      {email && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
          <p>ตอนนี้ล็อกอินด้วย <b className="break-all">{email}</b></p>
          {reason === "no_access" && <p className="mt-1 text-slate-600">ถ้าไม่ใช่อีเมลที่เจ้าของโครงการเพิ่มไว้ กด &quot;ใช้อีเมลอื่น&quot; แล้วเลือกบัญชี Google ให้ถูก ถ้าใช่ ให้เทียบตัวสะกดกับเมนู &quot;ผู้ใช้ในโครงการ&quot; ทีละตัว</p>}
        </div>
      )}
      {mine.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
          <p className="mb-2 font-semibold">โครงการที่อีเมลนี้เข้าได้</p>
          <ul className="flex flex-col gap-2">
            {mine.map((m) => (
              <li key={m.slug}><a href={projectUrl(m.slug)} className="flex min-h-11 items-center justify-between rounded-md border border-slate-300 px-3 font-medium hover:border-brand-400 hover:text-brand-600">{m.name}<span aria-hidden="true">›</span></a></li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex gap-2">
        <Link href="/" className="flex min-h-11 items-center rounded-md border border-slate-300 px-4 font-medium">กลับหน้าหลัก</Link>
        <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}>
          <button className="min-h-11 rounded-md border border-slate-300 px-4 font-medium">ใช้อีเมลอื่น</button>
        </form>
      </div>
    </main>
  );
}
