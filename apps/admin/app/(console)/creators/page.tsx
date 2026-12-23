import { UsersPage } from "@/components/users-page";

export default function CreatorsPage({ searchParams }: PageProps<"/creators">) {
  return <UsersPage role="creator" searchParams={searchParams} />;
}
