"use client";
import { SLIDES } from "@/components/explain/slides";
import { Pager } from "@/components/pager";

export default function Explain() {
  return <Pager title="Explain mode" slides={SLIDES} other={{ href: "/walkthrough", label: "Walkthrough" }} />;
}
