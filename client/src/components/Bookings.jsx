import React, { useState, useEffect } from "react";
import { api, date, money } from "../api";
export default function Bookings({ data, run, refresh }) {
  const [now, tick] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  function change(id, action) {
    run(async () => {
      await api("bookings/" + id + "/" + action, {});
      await refresh();
    });
  }
  if (!data.bookings.length)
    return (
      <section className="card">
        Your held spaces and tickets will appear here.
      </section>
    );
  return (
    <div className="tickets">
      {data.bookings.map((b) => {
        const left = Math.ceil((Date.parse(b.expiresAt) - now) / 1000);
        const status =
          b.status === "HELD" && left <= 0
            ? "EXPIRED"
            : b.status === "CONFIRMED" && Date.parse(b.end) <= now
              ? "ENDED"
              : b.status;
        return (
          <section key={b._id} className="card">
            <div className="row">
              <small>{status}</small>
              <b>{money(b.pricePaise)}</b>
            </div>
            <h2>
              {b.lot} · {b.code}
            </h2>
            <p>{b.registration}</p>
            <p>
              {date(b.start)} – {date(b.end)}
            </p>
            {status === "HELD" && (
              <button onClick={() => change(b._id, "confirm")}>
                Pay from wallet · {Math.floor(left / 60)}:
                {String(left % 60).padStart(2, "0")}
              </button>
            )}
            {["CONFIRMED", "INSIDE"].includes(status) && (
              <>
                <small>GATE TICKET</small>
                <code>{b.ticket}</code>
              </>
            )}
            {["HELD", "CONFIRMED"].includes(status) &&
              Date.parse(b.start) > now && (
                <button
                  className="link"
                  onClick={() => {
                    if (confirm("Cancel this booking?"))
                      change(b._id, "cancel");
                  }}
                >
                  {status === "HELD"
                    ? "Release hold"
                    : "Cancel for full refund"}
                </button>
              )}
          </section>
        );
      })}
    </div>
  );
}
