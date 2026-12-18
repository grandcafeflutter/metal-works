"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import MainHeader from "@/components/layout/MainHeader";
import { ArrowRight, Building2, ChartNoAxesCombined, Megaphone, Package, TrendingUp, Users } from "lucide-react";

const modules = [
  { id: "sales", name: "Sales", description: "Manage leads, quotations and customer orders.", icon: TrendingUp },
  { id: "marketing", name: "Marketing", description: "Run campaigns and track performance.", icon: Megaphone },
  { id: "products", name: "Products", description: "Manage product catalogue, materials and pricing.", icon: Package },
  { id: "branches", name: "Branches", description: "Manage company branches and operations.", icon: Building2 },
  { id: "reports", name: "Reports", description: "View business insights and performance reports.", icon: ChartNoAxesCombined },
  { id: "team", name: "Team", description: "Manage staff, roles and access permissions.", icon: Users },
];

export default function ModulesPage() {
  const router = useRouter();

  return (
    <main className="launcher-page">
      <div className="launcher-light launcher-light-one" />
      <div className="launcher-light launcher-light-two" />
      <MainHeader />

      <section className="launcher-content">
        <div className="launcher-grid">
          {modules.map((item, index) => {
            const Icon = item.icon;
            return <motion.button key={item.id} onClick={() => router.push(`/modules/${item.id}`)} initial={{ opacity: 0, y: 25 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: index * 0.08 }} whileHover={{ y: -5 }} whileTap={{ scale: 0.98 }} className="launcher-card">
              <div className="launcher-card-icon"><Icon size={31} strokeWidth={2} /></div>
              <div className="launcher-card-content"><h3>{item.name}</h3><p>{item.description}</p></div>
              <div className="launcher-card-arrow"><ArrowRight size={20} /></div>
            </motion.button>;
          })}
        </div>
      </section>
    </main>
  );
}
