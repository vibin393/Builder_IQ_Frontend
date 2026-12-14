"use client";

import { CategoriesManager } from "@/components/optplus/CategoriesManager";
import { OptionsSubnav } from "@/components/optplus/common";
import { PageHeader } from "@/components/ui";

export default function OptionCategoriesPage() {
  return (
    <>
      <PageHeader title="Option categories" subtitle="Your company's option categories. Built-in ones keep older data and reports working." />
      <OptionsSubnav />
      <CategoriesManager />
    </>
  );
}
