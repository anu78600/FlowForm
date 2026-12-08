"use client"

import { useEffect } from "react"

/**
 * Replaces the root layout when it fails, so it cannot rely on the app's
 * stylesheet or fonts: everything here is inline.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null

  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f6f7f9",
          color: "#0f172a",
          fontFamily: 'system-ui, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <title>Something went wrong · FormFlow</title>
        <main role="alert" style={{ maxWidth: "28rem", padding: "1.5rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.25rem", fontWeight: 600, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#475569", fontSize: "0.875rem", lineHeight: 1.6 }}>
            FormFlow could not be loaded. Try again. If it keeps happening, send the reference below to your
            administrator.
          </p>
          {digest ? <p style={{ color: "#5f6b7d", fontSize: "0.75rem" }}>Reference: {digest}</p> : null}
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: "1rem",
              height: "2.25rem",
              padding: "0 0.875rem",
              border: 0,
              borderRadius: "0.375rem",
              background: "#1b64be",
              color: "#fff",
              fontSize: "0.875rem",
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  )
}
