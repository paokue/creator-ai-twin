import { PageHeader } from "@/components/ui";
import { getI18n } from "@/lib/admin";

export default async function NotFound() {
  const { t } = await getI18n();
  return <PageHeader title={t.common.notFound} subtitle={t.common.notFoundBody} />;
}
