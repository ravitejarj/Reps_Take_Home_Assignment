"use client";
import { SLIDES } from "@/components/walkthrough/slides";
import { Pager } from "@/components/pager";

export default function Walkthrough() {
  return <Pager title="Walkthrough" slides={SLIDES} other={{ href: "/explain", label: "Explain mode" }} />;
}
