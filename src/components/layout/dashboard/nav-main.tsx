"use client"

import { ChevronRight, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import * as React from "react"

import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuAction,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    useSidebar,
} from "@/components/ui/sidebar"

export function NavMain({
    items,
}: {
    items: {
        title: string
        url: string
        icon?: LucideIcon
        isActive?: boolean
        items?: {
            title: string
            url: string
        }[]
    }[]
}) {
    const pathname = usePathname()
    const { state } = useSidebar()

    const isActiveExact = (url: string) => pathname === url

    return (
        <SidebarGroup>
            <SidebarGroupLabel className="group-data-[state=collapsed]:hidden">Platform</SidebarGroupLabel>
            <SidebarMenu>
                {items.map((item) => {
                    const hasChildren = item.items && item.items.length > 0;

                    if (!hasChildren) {
                        const isItemActive = isActiveExact(item.url);
                        return (
                            <SidebarMenuItem key={item.title}>
                                <SidebarMenuButton
                                    asChild
                                    tooltip={item.title}
                                    isActive={isItemActive}
                                    className="text-zinc-400 hover:text-white hover:bg-zinc-800/50 group-data-[state=collapsed]:justify-center"
                                >
                                    <Link href={item.url}>
                                        {item.icon && <item.icon />}
                                        <span className="group-data-[state=collapsed]:hidden">{item.title}</span>
                                    </Link>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        )
                    }

                    // If it has children, checking if any child is active
                    const isChildActive = hasChildren && item.items?.some(sub => isActiveExact(sub.url));
                    const defaultOpen = isChildActive || item.isActive;

                    return (
                        <Collapsible
                            key={item.title}
                            asChild
                            defaultOpen={defaultOpen}
                            className="group/collapsible"
                        >
                            <SidebarMenuItem>
                                <CollapsibleTrigger asChild>
                                    <SidebarMenuButton
                                        tooltip={item.title}
                                        className="text-zinc-400 hover:text-white hover:bg-zinc-800/50 group-data-[state=collapsed]:justify-center"
                                    >
                                        {item.icon && <item.icon />}
                                        <span className="group-data-[state=collapsed]:hidden">{item.title}</span>
                                        <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90 group-data-[state=collapsed]:hidden" />
                                    </SidebarMenuButton>
                                </CollapsibleTrigger>

                                <CollapsibleContent className="group-data-[state=collapsed]:hidden">
                                    <SidebarMenuSub>
                                        {item.items?.map((subItem) => {
                                            const isSubActive = isActiveExact(subItem.url)
                                            return (
                                                <SidebarMenuSubItem key={subItem.title}>
                                                    <SidebarMenuSubButton
                                                        asChild
                                                        isActive={isSubActive}
                                                        className={isSubActive ? "bg-zinc-800 text-white font-medium" : "text-zinc-400 hover:text-white hover:bg-zinc-800/30"}
                                                    >
                                                        <Link href={subItem.url}>
                                                            <span>{subItem.title}</span>
                                                        </Link>
                                                    </SidebarMenuSubButton>
                                                </SidebarMenuSubItem>
                                            )
                                        })}
                                    </SidebarMenuSub>
                                </CollapsibleContent>
                            </SidebarMenuItem>
                        </Collapsible>
                    )
                })}
            </SidebarMenu>
        </SidebarGroup>
    )
}
