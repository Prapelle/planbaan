import Link from "next/link";
import { signOut } from "@/auth";
import { cfg, type ProjectCtx } from "@/lib/context";
import type { CountSpec } from "@/lib/tenant-db";
import { STALE_DAYS as S_STALE_DAYS } from "@/lib/sales";
import { SOURCE_LABEL } from "@/lib/entitlement";
import { Bell } from "./Bell";
import { PwaPing } from "./PwaPing";
import { SubmitGuard } from "./SubmitGuard";
import { ROLE_LABEL, canExport, canGrantSupport, canManageMembers, canSeeCosts, canManagePromos } from "@/lib/roles";

/** ไอคอนเส้น (ตกแต่ง ซ่อนจากโปรแกรมอ่านหน้าจอ) */
const ICON: Record<string, string> = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  plots: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  users: "M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M21 20v-1a4 4 0 0 0-3-3.9M16 4.1a3.5 3.5 0 0 1 0 6.8",
  loan: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  build: "M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6",
  mkt: "M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1M16 9a3 3 0 0 1 0 6M19 6a7 7 0 0 1 0 12",
  team: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  member: "M15 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M19 8v6M16 11h6",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  export: "M12 3v12M7 10l5 5 5-5M4 21h16",
  menu: "M4 6h16M4 12h16M4 18h16",
  profit: "M3 17l5-5 4 4 8-8M15 8h5v5",
  calendar: "M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2",
  promo: "M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01",
  guide: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5M8 7h8M8 11h6",
  close: "M6 6l12 12M18 6L6 18",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4",
};
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={ICON[name]} />
    </svg>
  );
}

type NavItem = { href: string; label: string; icon: string; badge?: number };
type NavGroup = { title: string; items: NavItem[] };

/** ตัวเลขเตือนบนเมนู: ลูกค้าค้างติดตาม และงานก่อสร้างที่ไม่มีคนอัปเดต — นับในคำสั่งเดียว */
async function badgeCounts(ctx: ProjectCtx) {
  if (ctx.role === "foreman" && !ctx.project.construction_enabled) return { leads: 0, build: 0 };
  const now = Date.now();
  const staleLead = new Date(now - (S_STALE_DAYS + 1) * 86400_000).toISOString();
  const staleBuild = new Date(now - (Number(ctx.project.build_stale_days ?? 7) + 1) * 86400_000).toISOString();
  try {
    const closed = ctx.project.kind === "builder" ? ["lost", "transferred", "loan"] : ["lost", "transferred"]; // รับสร้างบ้านขั้นก่อสร้างไม่นับค้าง
    const specs: CountSpec[] = [{ table: "leads", notIn: { stage: closed, last_contact_at: [""] }, lt: { last_contact_at: staleLead } }];
    if (ctx.project.construction_enabled) specs.push({ table: "builds", where: { status: "active" }, lt: { last_update_at: staleBuild } });
    const [leads, build = 0] = await ctx.db.countMany(specs);
    return { leads: ctx.role === "foreman" ? 0 : leads, build };
  } catch { return { leads: 0, build: 0 }; }
}

function navGroups(ctx: ProjectCtx, b: { leads: number; build: number }): NavGroup[] {
  const builder = ctx.project.kind === "builder";
  const build: NavItem = { href: "/build", label: builder ? "งานก่อสร้าง" : "ก่อสร้าง", icon: "build", badge: b.build };
  const guide: NavItem = { href: "/guide", label: "คู่มือการใช้งาน", icon: "guide" };
  if (ctx.role === "foreman") return [{ title: "", items: [build, { href: "/calendar", label: "ปฏิทิน", icon: "calendar" }, guide] }];
  const groups: NavGroup[] = [
    { title: "", items: [{ href: "/", label: "ภาพรวม", icon: "home" }, { href: "/calendar", label: "ปฏิทิน", icon: "calendar" }] },
    { title: "งานขาย", items: builder
      ? [{ href: "/leads", label: "ลูกค้า", icon: "users", badge: b.leads }]
      : [{ href: "/plots", label: "ผังแปลง", icon: "plots" }, { href: "/leads", label: "ลูกค้า", icon: "users", badge: b.leads }, { href: "/loans", label: "สินเชื่อ", icon: "loan" }] },
    { title: "งานก่อสร้าง", items: [build] },
    { title: "วัดผล", items: [
      { href: "/marketing", label: "การตลาด", icon: "mkt" }, { href: "/team", label: "ผลงานรายคน", icon: "team" },
      ...(ctx.project.construction_enabled && canSeeCosts(ctx.role) ? [{ href: "/profit", label: "กำไรรายหลัง", icon: "profit" }] : []),
    ] },
    { title: "ตั้งค่าโครงการ", items: [
      ...(canManageMembers(ctx.role) ? [{ href: "/members", label: "ผู้ใช้ในโครงการ", icon: "member" }] : []),
      ...(canGrantSupport(ctx.role) ? [{ href: "/support", label: "สิทธิ์ทีมช่วยเหลือ", icon: "shield" }] : []),
      ...(ctx.project.kind !== "builder" && canManagePromos(ctx.role, ctx.access.supportCanEdit) ? [{ href: "/promotions", label: "โปรโมชั่น", icon: "promo" }] : []),
      ...(canExport(ctx.role) ? [{ href: "/export", label: "ส่งออกข้อมูล", icon: "export" }] : []),
    ] },
    { title: "ช่วยเหลือ", items: [guide] },
  ];
  return groups.filter((g) => g.items.length);
}

function Badge({ n }: { n?: number }) {
  if (!n) return null;
  return <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ff4d4f] px-1.5 text-xs font-medium text-white">{n > 99 ? "99+" : n}<span className="sr-only"> รายการที่ต้องตาม</span></span>;
}

function NavList({ groups, active, big }: { groups: NavGroup[]; active: string; big?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      {groups.map((g, i) => (
        <div key={i} className="flex flex-col gap-1">
          {g.title && <div className="px-4 pb-0.5 pt-1 text-xs text-slate-600">{g.title}</div>}
          {g.items.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active === n.href ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-4 ${big ? "min-h-12 text-[15px]" : "min-h-10 text-sm"} ${active === n.href ? "bg-brand-50 font-medium text-brand-600" : "text-black/[.88] hover:bg-black/[.04]"}`}>
              <Icon name={n.icon} size={big ? 20 : 16} />
              <span className="flex-1">{n.label}</span>
              <Badge n={n.badge} />
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}

export async function ProjectShell({ ctx, active, children }: { ctx: ProjectCtx; active: string; children: React.ReactNode }) {
  const badges = await badgeCounts(ctx);
  const groups = navGroups(ctx, badges);
  const builder = ctx.project.kind === "builder";
  const foreman = ctx.role === "foreman";
  const flat = groups.flatMap((g) => g.items);
  const pick = (href: string) => flat.find((n) => n.href === href);
  const tabs = (builder ? ["/", "/build", "/leads", "/marketing"] : ["/", "/plots", "/leads", "/build"]).map(pick).filter((n): n is NavItem => !!n);
  const base = cfg().baseDomain;
  const switchHref = base ? `https://${base}/` : "/api/dev/project?slug=&next=/";
  const kindLabel = builder ? "รับสร้างบ้าน" : "โครงการจัดสรร";
  const pageLabel = active === "/notifications" ? "แจ้งเตือน" : pick(active)?.label ?? "";
  const logout = async () => { "use server"; await signOut({ redirectTo: "/login" }); };
  const account = (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col">
        <span className="break-all text-[13px] font-semibold">{ctx.email}</span>
        <span className="text-xs text-slate-600">{ROLE_LABEL[ctx.role]}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={switchHref} className="flex min-h-10 flex-1 whitespace-nowrap items-center justify-center rounded-lg border border-slate-300 px-3 text-[13px] font-medium text-slate-700 hover:bg-slate-100">โครงการอื่น</a>
        <form action={logout} className="flex flex-1"><button className="min-h-10 flex-1 whitespace-nowrap rounded-lg border border-slate-300 px-3 text-[13px] font-medium text-slate-700 hover:bg-slate-100">ออกจากระบบ</button></form>
      </div>
    </div>
  );

  return (
    <div className="pb-app flex min-h-screen flex-col">
      {ctx.access.via === "support" && (
        <div role="status" className="bg-ops-900 px-4 py-2 text-sm text-white">
          <span className="font-semibold text-ops-mint">ทีม PlanBaan</span> คุณเข้าโครงการนี้ในฐานะทีมช่วยเหลือ ({ctx.access.supportCanEdit ? "แก้ไขได้" : "ดูอย่างเดียว"}) สิทธิ์หมดอายุ{" "}
          {new Date(ctx.access.grantExpiresAt ?? "").toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} · ทุกการเข้าถึงถูกบันทึกให้ลูกค้าเห็น
        </div>
      )}
      <EntBanner ctx={ctx} />
      <PwaPing slug={ctx.project.slug} />
      <SubmitGuard />

      {/* มือถือ: หัวหน้าเล็ก */}
      <header className="relative flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white pl-4 pr-2 md:hidden">
        <div className="min-w-0">
          <div className="truncate text-xs text-slate-600">{ctx.project.name}</div>
          <div className="truncate text-[17px] font-semibold leading-tight">{pageLabel || "PlanBaan"}</div>
        </div>
        {foreman ? (
          <div className="flex shrink-0 items-center gap-1">
            <Bell active={active === "/notifications"} />
            <Link href={active === "/calendar" ? "/build" : "/calendar"} className="flex min-h-10 items-center rounded-lg border border-slate-300 px-3 text-[13px] font-medium">{active === "/calendar" ? "ก่อสร้าง" : "ปฏิทิน"}</Link>
            <details className="relative">
              <summary className="flex min-h-10 cursor-pointer list-none items-center rounded-lg border border-slate-300 px-3 text-[13px] font-medium [&::-webkit-details-marker]:hidden">อื่น ๆ</summary>
              <div className="absolute right-0 z-50 mt-1 flex w-40 flex-col gap-1 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
                <Link href="/guide" className="flex min-h-10 items-center rounded-md px-2 text-sm hover:bg-slate-100">คู่มือ</Link>
                <form action={logout}><button className="flex min-h-10 w-full items-center rounded-md px-2 text-sm hover:bg-slate-100">ออกจากระบบ</button></form>
              </div>
            </details>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-1">
            <details className="group">
              <summary aria-label="ค้นหาลูกค้า" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 [&::-webkit-details-marker]:hidden"><Icon name="search" size={22} /></summary>
              <div className="absolute inset-x-0 top-full z-50 border-b border-slate-200 bg-white px-4 py-3 shadow-md"><SearchBox autoFocus /></div>
            </details>
            <Bell active={active === "/notifications"} />
          </div>
        )}
      </header>

      <div className="flex flex-1">
        {/* คอม: แถบเมนูซ้าย */}
        <aside className="hidden w-[220px] shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
          <Link href="/" className="flex h-16 items-center gap-2.5 px-6 text-base font-semibold text-black/[.88]">
            <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-600 text-white"><Icon name="home" size={16} /></span>PlanBaan
          </Link>
          <div className="px-6 pb-3">
            <div className="font-semibold leading-snug">{ctx.project.name}</div>
            <div className="text-xs text-slate-600">{kindLabel}{ctx.project.province ? ` · ${ctx.project.province}` : ""}</div>
          </div>
          <nav aria-label="เมนูหลัก" className="px-2"><NavList groups={groups} active={active} /></nav>
          <div className="mt-auto border-t border-slate-200 px-4 py-4">{account}</div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="hidden h-16 items-center gap-4 border-b border-slate-200 bg-white px-6 md:flex">
            <nav aria-label="ตำแหน่งหน้า" className="min-w-0 flex-1 truncate text-slate-600">
              <Link href="/" className="text-slate-600 hover:text-brand-600">{ctx.project.name}</Link>
              {pageLabel && active !== "/" && <> <span aria-hidden="true">/</span> <span className="text-black/[.88]">{pageLabel}</span></>}
            </nav>
            {!foreman && <div className="w-80"><SearchBox /></div>}
            <Bell active={active === "/notifications"} />
            <span aria-hidden="true" title={ctx.email} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold uppercase text-white">{ctx.email.slice(0, 1)}</span>
          </header>
          <main className={`min-w-0 flex-1 p-3 md:p-6 ${foreman ? "" : "pb-28 md:pb-6"}`}>
            {children}
          </main>
        </div>
      </div>

      {/* มือถือ: แถบปุ่มล่าง + เมนูทั้งหมด */}
      {!foreman && (
        <nav aria-label="เมนูหลัก" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
          {tabs.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active === n.href ? "page" : undefined}
              className={`relative flex min-h-[60px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${active === n.href ? "font-semibold text-brand-600" : "text-slate-600"}`}>
              <Icon name={n.icon} size={22} />
              <span>{n.label}</span>
              {!!n.badge && <span className="absolute left-1/2 top-1.5 ml-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#ff4d4f] px-1 text-[11px] font-medium text-white">{n.badge > 99 ? "99+" : n.badge}</span>}
            </Link>
          ))}
          <details className="group flex flex-1">
            <summary className="flex min-h-[60px] flex-1 cursor-pointer list-none flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-600 [&::-webkit-details-marker]:hidden group-open:font-semibold group-open:text-brand-600">
              <span className="group-open:hidden"><Icon name="menu" size={22} /></span>
              <span className="hidden group-open:block"><Icon name="close" size={22} /></span>
              <span className="group-open:hidden">เมนู</span><span className="hidden group-open:inline">ปิดเมนู</span>
            </summary>
            <div className="fixed inset-x-0 bottom-[61px] top-0 z-50 flex flex-col bg-slate-900/40">
              <div className="mt-auto flex max-h-full flex-col gap-4 overflow-y-auto rounded-t-2xl bg-white px-3 pb-4 pt-4">
                <div className="px-2">
                  <div className="text-base font-bold">{ctx.project.name}</div>
                  <div className="text-[13px] text-slate-600">{kindLabel}</div>
                </div>
                <nav aria-label="เมนูทั้งหมด"><NavList groups={groups} active={active} big /></nav>
                <div className="border-t border-slate-200 px-2 pt-3">{account}</div>
              </div>
            </div>
          </details>
        </nav>
      )}
    </div>
  );
}

/** ค้นหาลูกค้าจากทุกหน้า (ชื่อ เบอร์ หรือรหัสแปลง) → หน้าลูกค้า */
function SearchBox({ autoFocus }: { autoFocus?: boolean }) {
  return (
    <form action="/leads" role="search" className="flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-slate-600 hover:border-brand-400 focus-within:border-brand-400 focus-within:shadow-[0_0_0_2px_rgba(5,145,255,0.1)]">
      <Icon name="search" />
      <input name="q" type="search" required autoFocus={autoFocus} placeholder="ค้นหาลูกค้า ชื่อ เบอร์ หรือแปลง" aria-label="ค้นหาลูกค้า" className="h-10 w-full bg-transparent text-sm text-black/[.88] outline-none md:h-8" />
    </form>
  );
}

export function Notice({ error, msg }: { error?: string; msg?: string }) {
  if (error) return <p role="alert" className="mb-4 rounded-lg border border-[#ffccc7] bg-[#fff2f0] px-4 py-2.5 text-sm text-black/[.88]">{error}</p>;
  if (msg) return <p role="status" className="mb-4 rounded-lg border border-[#b7eb8f] bg-[#f6ffed] px-4 py-2.5 text-sm text-black/[.88]">{msg}</p>;
  return null;
}

export const SALE_COLOR: Record<string, string> = {
  available: "bg-white text-slate-900 border-slate-400",
  booked: "bg-amber-300 text-slate-900 border-amber-500",
  loan: "bg-blue-700 text-white border-blue-800",
  transferred: "bg-slate-900 text-white border-slate-900",
  rent: "bg-violet-700 text-white border-violet-800",
};

const thDay = (d: string) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");

/** แถบเตือนสิทธิ์ใช้งาน: เห็นเฉพาะเจ้าของ/ผู้จัดการ ยกเว้นโหมดดูอย่างเดียวที่ทุกคนต้องรู้ */
function EntBanner({ ctx }: { ctx: ProjectCtx }) {
  const e = ctx.ent;
  const boss = ctx.role === "owner" || ctx.role === "manager";
  if (e.state === "readonly")
    return <div role="alert" className="bg-red-700 px-4 py-2 text-sm text-white">
      โครงการอยู่ในโหมดดูอย่างเดียว ดูและส่งออกข้อมูลได้ แต่แก้ไขไม่ได้ ข้อมูลทั้งหมดยังอยู่ครบ{boss ? " · ติดต่อทีม PlanBaan เพื่อต่อสิทธิ์" : " · แจ้งเจ้าของโครงการ"}
    </div>;
  if (!boss) return null;
  if (e.state === "grace")
    return <div role="alert" className="bg-red-50 px-4 py-2 text-sm font-medium text-red-800">
      สิทธิ์ใช้งาน ({SOURCE_LABEL[e.source]}) หมดเมื่อ {thDay(e.until)} ยังใช้งานได้ถึง {thDay(e.readonlyFrom)} หลังจากนั้นจะเป็นโหมดดูอย่างเดียว
    </div>;
  if (e.state === "expiring")
    return <div role="status" className="bg-amber-100 px-4 py-2 text-sm text-amber-900">
      สิทธิ์ใช้งาน ({SOURCE_LABEL[e.source]}) ถึง {thDay(e.until)} อีก {e.daysLeft} วัน · ใช้ฟรีต่อเมื่อยอดซื้อ Pure Product ถึงขั้นต่ำ
    </div>;
  return null;
}
