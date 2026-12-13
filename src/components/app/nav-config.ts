import {
  LayoutDashboard, MessagesSquare, FlaskConical, Swords, Lightbulb, GraduationCap, BookOpenCheck, Archive,
  Network, Workflow, LineChart, Building2, Siren, ShoppingBag, BarChart3, Map, Calculator, TestTube2,
  NotebookPen, ShieldAlert, History, Bookmark, ListChecks, Bell, Settings, Layers, Megaphone, Sunrise, Plug, type LucideIcon,
} from "lucide-react";

export type NavItem = { key: string; label: string; href: string; icon: LucideIcon; phase: number; available: boolean };
export type NavGroup = { label: string; items: NavItem[] };

/** Sidebar config. Items become available as their phase ships — unavailable items are not links. */
export function navGroups(assistantName: string): NavGroup[] {
  const i = (key: string, label: string, href: string, icon: LucideIcon, phase: number, available = false): NavItem => ({ key, label, href, icon, phase, available });
  return [
    {
      label: "Intelligence",
      items: [
        i("command", "Command Center", "/app", LayoutDashboard, 1, true),
        i("mentor", `${assistantName} — AI Mentor`, "/app/mentor", MessagesSquare, 1, true),
        i("decision-lab", "Decision Lab", "/app/decision-lab", FlaskConical, 2, true),
        i("debate", "Debate Room", "/app/debate", Swords, 2, true),
        i("opportunities", "Opportunity Center", "/app/opportunities", Lightbulb, 3, true),
      ],
    },
    {
      label: "Learning",
      items: [
        i("academy", "Academy", "/app/academy", GraduationCap, 2, true),
        i("flashcards", "Flashcards", "/app/flashcards", Layers, 2, true),
        i("principles", "Principles Library", "/app/principles", BookOpenCheck, 1, true),
        i("cases", "Case Study Vault", "/app/case-studies", Archive, 2, true),
        i("concepts", "Concept Explorer", "/app/concepts", Network, 2),
        i("frameworks", "Frameworks & Playbooks", "/app/frameworks", Workflow, 2, true),
        i("experiences", "Experience Vault", "/app/experiences", History, 2, true),
        i("progress", "My Learning Progress", "/app/progress", LineChart, 2, true),
      ],
    },
    {
      label: "Business",
      items: [
        i("businesses", "My Businesses", "/app/businesses", Building2, 1, true),
        i("meta-audit", "Meta Funnel Check", "/app/meta-audit", Megaphone, 3, true),
        i("briefing", "Daily Briefing", "/app/briefing", Sunrise, 3, true),
        i("integrations", "Integrations", "/app/integrations", Plug, 4, true),
        i("war-room", "Business War Room", "/app/war-room", Siren, 3, true),
        i("orders", "Orders Intelligence", "/app/orders", ShoppingBag, 3, true),
        i("analytics", "Performance Analytics", "/app/analytics", BarChart3, 3, true),
        i("strategy", "Strategy Builder", "/app/strategy", Map, 3),
        i("simulators", "Business Simulators", "/app/simulators", Calculator, 3, true),
        i("experiments", "Experiments", "/app/experiments", TestTube2, 3, true),
      ],
    },
    {
      label: "Personal",
      items: [
        i("journal", "Decision Journal", "/app/journal", NotebookPen, 2, true),
        i("mistakes", "Mistake Vault", "/app/mistakes", ShieldAlert, 2, true),
        i("saved", "Saved Conversations", "/app/conversations", Bookmark, 1, true),
        i("actions", "Action Center", "/app/actions", ListChecks, 3, true),
        i("notifications", "Notifications", "/app/notifications", Bell, 3, true),
        i("settings", "Settings", "/app/settings", Settings, 1, true),
      ],
    },
  ];
}
