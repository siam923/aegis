import Link from "next/link";
import { ArrowRight, Bot, Globe, Zap, Shield } from "lucide-react";
import { auth } from "@/app/(auth)/auth";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";

export default async function Page() {
  const session = await auth();
  const user = session?.user;

  return (
    <div className="min-h-screen bg-background">
      <Header user={user} />

      {/* Hero */}
      <main className="max-w-4xl mx-auto px-6 py-24 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-muted text-muted-foreground text-sm mb-6">
          <Zap size={14} />
          <span>AI-Powered QA Testing</span>
        </div>

        <h1 className="text-4xl md:text-5xl font-bold text-foreground tracking-tight mb-4">
          Automate your QA with
          <br />
          <span className="text-primary">intelligent agents</span>
        </h1>

        <p className="text-lg text-muted-foreground max-w-xl mx-auto mb-8">
          AEGIS navigates websites, interacts with elements, and verifies
          behaviors—all through natural language commands.
        </p>

        <div className="flex items-center justify-center gap-3">
          {user ? (
            <Link href="/chat">
              <Button size="lg">
                Go to Dashboard
                <ArrowRight size={16} className="ml-2" />
              </Button>
            </Link>
          ) : (
            <>
              <Link href="/login">
                <Button size="lg">
                  Get Started
                  <ArrowRight size={16} className="ml-2" />
                </Button>
              </Link>
              <Link href="/register">
                <Button size="lg" variant="outline">
                  Sign Up
                </Button>
              </Link>
            </>
          )}
        </div>
      </main>

      {/* Features */}
      <section className="max-w-4xl mx-auto px-6 pb-24">
        <div className="grid md:grid-cols-3 gap-6">
          <FeatureCard
            icon={<Bot size={20} />}
            title="Natural Language"
            description="Describe tests in plain English. No code required."
          />
          <FeatureCard
            icon={<Globe size={20} />}
            title="Browser Automation"
            description="Navigate, click, type, and verify across any website."
          />
          <FeatureCard
            icon={<Shield size={20} />}
            title="Visual Verification"
            description="Screenshots and visual assertions for every step."
          />
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-6 text-center text-sm text-muted-foreground">
        Built with Next.js and Playwright
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="p-6 rounded-xl border border-border bg-card">
      <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="font-medium text-foreground mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
