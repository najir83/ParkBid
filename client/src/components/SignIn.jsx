import React, { useState } from "react";
import { api, fields } from "../api";
import { ArrowRight } from "lucide-react";
export default function SignIn({ run, refresh, logo }) {
  const [signup, set] = useState(false);
  function submit(e) {
    e.preventDefault();
    const { name, email, password } = fields(e);
    run(async () => {
      if (signup) await api("auth/register", { name, email, password });
      sessionStorage.token = (
        await api("auth/login", { email, password })
      ).token;
      await refresh();
    });
  }
  return (
    <main className="welcome">
      <section>
        {logo}
        <div className="sign">
          <small>DRIVER & OPERATOR ACCESS</small>
          <h1>{signup ? "Create account" : "Welcome back"}</h1>
          <p>
            {signup
              ? "Register to reserve your first space."
              : "Sign in to manage your parking."}
          </p>
          <form onSubmit={submit}>
            {signup && (
              <label>
                Full name
                <input required name="name" autoComplete="name" />
              </label>
            )}
            <label>
              Email
              <input
                required
                type="email"
                name="email"
                placeholder="you@example.com"
                autoComplete="email"
              />
            </label>
            <label>
              Password
              <input
                required
                type="password"
                name="password"
                autoComplete={signup ? "new-password" : "current-password"}
                minLength={8}
                placeholder="At least 8 characters"
              />
            </label>
            <button>
              {signup ? "Create account" : "Sign in"}
              <ArrowRight size={18} />
            </button>
          </form>
          <p>
            {signup ? "Already registered?" : "New to ParkBid?"}{" "}
            <button className="link" onClick={() => set(!signup)}>
              {signup ? "Sign in" : "Create account"}
            </button>
          </p>
        </div>
      </section>
      <aside>
        <div className="road">
          <div className="lines">
            <i>01</i>
            <i className="chosen">02</i>
            <i>03</i>
          </div>
          <div className="arrow">➜</div>
        </div>
        <div className="caption">
          <small>PARKBID / 01</small>
          <h1>
            Find a space.
            <br />
            Make it yours.
          </h1>
        </div>
      </aside>
    </main>
  );
}
