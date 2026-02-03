import { redirect } from "next/navigation";
import { auth } from "@/app/(auth)/auth";
import { ChatInterface } from "@/components/chat-interface";
import type { UIMessage } from "@ai-sdk/react";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();

  // Require authentication to access chat
  if (!session?.user) {
    redirect("/login");
  }

  // Fetch messages from backend
  let initialMessages: UIMessage[] = [];

  if (session.user.id) {
    try {
      const res = await fetch(
        `http://localhost:4000/api/history/message/chat/${id}`,
        {
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
          },
          cache: "no-store",
        },
      );

      if (res.ok) {
        const data = await res.json();
        // Assuming data.messages is the array
        if (data.messages && Array.isArray(data.messages)) {
          initialMessages = data.messages.map((m: any) => ({
            id: m.id,
            role: m.role,
            content: m.content || "", // Fallback if content missing
            parts: m.parts || [{ type: "text", text: m.content || "" }],
            createdAt: new Date(m.createdAt),
          }));
        }
      }
    } catch (e) {
      console.error("Failed to fetch messages", e);
    }
  }

  return (
    <ChatInterface
      id={id}
      initialMessages={initialMessages}
      accessToken={session.accessToken}
    />
  );
}
