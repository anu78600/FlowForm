import { ArrowLeft } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"

import { AuthPanel } from "@/components/auth/auth-panel"

import { ForgotForm } from "./forgot-form"

export const metadata: Metadata = { title: "Reset your password" }

export default function ForgotPasswordPage() {
  return (
    <AuthPanel
      title="Reset your password"
      description="Enter the email address you sign in with. We'll email you a link to choose a new password."
      footer={
        <Link href="/login" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
          <ArrowLeft className="size-4" aria-hidden />
          Back to sign in
        </Link>
      }
    >
      <ForgotForm />
    </AuthPanel>
  )
}
