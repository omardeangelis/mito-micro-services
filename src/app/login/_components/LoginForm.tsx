"use client"

import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/authClient"

type DevAccount = "admin" | "operator" | "typicalOperator"

/**
 * "Accedi" with Microsoft; with `testLogin` the email of the test login
 * (AUTH_TEST_LOGIN, spec auth-better-auth OQ6); with `devLogin` the quick
 * login of local development on the three accounts of the seed, as in
 * apps/web (the endpoint exists only where `authConfigFrom` opens it). Where
 * each login ends the server decides (D15).
 */
export function LoginForm({
  testLogin,
  devLogin = false,
}: {
  testLogin: boolean
  devLogin?: boolean
}) {
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const [failed, setFailed] = useState(false)

  const signInWithMicrosoft = async () => {
    setFailed(false)
    const { error } = await authClient.signIn.social({
      provider: "microsoft",
      callbackURL: "/dashboard",
    })
    if (error) setFailed(true)
  }

  const sendLink = async (event: FormEvent) => {
    event.preventDefault()
    setFailed(false)
    setSent(false)
    const { error } = await authClient.signIn.magicLink({
      email,
      callbackURL: "/dashboard",
    })
    if (error) setFailed(true)
    else setSent(true)
  }

  const signInAs = async (account: DevAccount) => {
    setFailed(false)
    const { error } = await authClient.$fetch("/sign-in/dev-account", {
      method: "POST",
      body: { account },
    })
    if (error) setFailed(true)
    // A full load: the client's session doesn't watch this path
    else window.location.assign("/dashboard")
  }

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <Button onClick={signInWithMicrosoft}>{"Accedi"}</Button>
      {testLogin && (
        <form
          onSubmit={sendLink}
          className="flex w-full max-w-xs flex-col gap-2"
        >
          <Label htmlFor="login-email">{"Email"}</Label>
          <Input
            id="login-email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" variant="outline">
            {"Invia il link"}
          </Button>
        </form>
      )}
      {devLogin && (
        <div className="flex w-full max-w-xs flex-col gap-2">
          <p className="text-center text-xs text-neutral-500">
            {"Accesso rapido, solo in locale"}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => signInAs("admin")}>
              {"Entra come admin"}
            </Button>
            <Button variant="outline" onClick={() => signInAs("operator")}>
              {"Entra come operatore"}
            </Button>
            <Button
              variant="outline"
              className="col-span-2"
              onClick={() => signInAs("typicalOperator")}
            >
              {"Entra con la giornata tipica"}
            </Button>
          </div>
        </div>
      )}
      {sent && (
        <p role="status" className="text-sm">
          {"Se l'indirizzo può accedere, riceverà il link"}
        </p>
      )}
      {failed && (
        <p role="alert" className="text-sm text-red-600">
          {"Accesso non riuscito"}
        </p>
      )}
    </div>
  )
}
