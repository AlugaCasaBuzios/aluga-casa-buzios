import type { Metadata } from "next";

import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";

export const metadata: Metadata = {
  title: "Guia do hóspede",
  robots: {
    index: false,
    follow: false,
  },
};

export default function HospedarPage() {
  return (
    <>
      <Header />

      <main className="flex min-h-[70vh] items-center justify-center bg-zinc-50 px-6 py-24">
        <p className="max-w-md text-center text-lg text-zinc-600">
          Use o link enviado na sua reserva.
        </p>
      </main>

      <Footer />
    </>
  );
}
