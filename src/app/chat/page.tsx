import { redirect } from "next/navigation";
import { auth } from "@/app/(auth)/auth";
import { Header } from "@/components/layout/header";
import { HomePage } from "@/components/home/home-page";

export default async function Page() {
  const session = await auth();

  // Require authentication to access home page
  if (!session?.user) {
    redirect("/login");
  }

  const user = session.user;
  const accessToken = session.accessToken;

  return (
    <div className="min-h-screen bg-background">
      <Header user={user} />
      <HomePage accessToken={accessToken} />
    </div>
  );
}
