import type { Metadata } from "next";
import { TransferWorkbench } from "@/components/transfer/TransferWorkbench";

export const metadata: Metadata = {
  title: "Import & Export",
};

export default function TransferPage() {
  return <TransferWorkbench />;
}
