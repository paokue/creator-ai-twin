import { UsersPage } from "@/components/users-page";

export default function FansPage({ searchParams }: PageProps<"/fans">) {
  return <UsersPage role="fan" searchParams={searchParams} />;
}
