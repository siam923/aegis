"use client";

import { usePathname } from "next/navigation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import React from "react";

// Route configuration for clean breadcrumb display
const ROUTE_CONFIG: Record<
  string,
  { label: string; showInBreadcrumb: boolean }
> = {
  dashboard: { label: "Dashboard", showInBreadcrumb: true },
  jobs: { label: "Jobs", showInBreadcrumb: true },
  settings: { label: "Settings", showInBreadcrumb: true },
  interview: { label: "Interview", showInBreadcrumb: true },
  "api-keys": { label: "API Keys", showInBreadcrumb: true },
};

// Check if a segment looks like an ID (MongoDB ObjectId or similar)
function isIdSegment(segment: string): boolean {
  // MongoDB ObjectID: 24 hex characters
  // UUIDs: contains dashes and alphanumeric
  return /^[a-f0-9]{24}$/i.test(segment) || /^[a-f0-9-]{36}$/i.test(segment);
}

export function DashboardHeader() {
  const pathname = usePathname();

  // Split pathname into segments and remove empty strings
  const segments = pathname.split("/").filter(Boolean);

  // Build simplified breadcrumbs - skip IDs, show clean labels
  const breadcrumbs: { title: string; href: string; isLast: boolean }[] = [];

  let currentPath = "";
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    currentPath += `/${segment}`;

    // Skip ID segments - they clutter the breadcrumb
    if (isIdSegment(segment)) {
      continue;
    }

    const config = ROUTE_CONFIG[segment.toLowerCase()];
    const isLast =
      i === segments.length - 1 ||
      // Also treat as last if remaining segments are all IDs
      segments.slice(i + 1).every(isIdSegment);

    breadcrumbs.push({
      title:
        config?.label || segment.charAt(0).toUpperCase() + segment.slice(1),
      href: currentPath,
      isLast,
    });
  }

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b border-zinc-800 transition-[width,height] ease-linear group-has-[[data-collapsible=icon]]/sidebar-wrapper:h-12 bg-zinc-900/50 backdrop-blur-sm sticky top-0 z-10 px-4">
      <div className="flex items-center gap-2">
        <SidebarTrigger className="-ml-1 text-zinc-400 hover:text-white" />
        <Separator orientation="vertical" className="mr-2 h-4 bg-zinc-700" />
        <Breadcrumb>
          <BreadcrumbList>
            {breadcrumbs.map((item, index) => (
              <React.Fragment key={`breadcrumb-${index}`}>
                <BreadcrumbItem>
                  {item.isLast ? (
                    <BreadcrumbPage className="text-zinc-200 font-medium">
                      {item.title}
                    </BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink
                      href={item.href}
                      className="text-zinc-500 hover:text-zinc-300 transition-colors"
                    >
                      {item.title}
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
                {!item.isLast && (
                  <BreadcrumbSeparator className="text-zinc-600" />
                )}
              </React.Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}
