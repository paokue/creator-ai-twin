import { setSceneActive } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { PageHeader, Status, Table } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { must } from "@/lib/query";

export default async function ScenesPage() {
  const { db, t } = await requireAdmin();
  const S = t.scenes;
  const rows = must(await db.from("scene_catalog").select("id, label, prompt_template, time_of_day, is_active").order("label"));
  return (
    <>
      <PageHeader title={S.title} subtitle={S.subtitle} />
      <Table caption={S.title} rows={rows} cols={[
        { head: t.cols.scene, cell: (x) => <span className="font-semibold">{x.label}</span> },
        { head: t.cols.prompt, cell: (x) => <span className="block min-w-64 max-w-lg text-sm text-ink-soft">{x.prompt_template}</span> },
        { head: t.cols.timeOfDay, cell: (x) => (x.time_of_day ?? []).join(", ") },
        { head: t.cols.status, cell: (x) => <Status value={x.is_active ? "active" : "off"} /> },
        { head: "", right: true, cell: (x) => <ActionButton small reason="none" label={x.is_active ? S.turnOff : S.turnOn} title={`${x.is_active ? S.turnOff : S.turnOn}: ${x.label}`}
          body={x.is_active ? S.turnOffBody : S.turnOnBody} action={setSceneActive.bind(null, x.id, !x.is_active)} /> },
      ]} />
    </>
  );
}
