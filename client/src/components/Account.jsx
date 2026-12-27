import React, { useState } from "react";
import { api, fields, date, money } from "../api";
export function Wallet({ data }) {
  return (
    <section className="card">
      <small>AVAILABLE BALANCE</small>
      <h1>{money(data.wallet.availableBalance)}</h1>
      <p>Reserved {money(data.wallet.reservedBalance)}</p>
      <h2>Transaction history</h2>
      {!data.transactions.length && <p>No transactions yet.</p>}
      {data.transactions.map((t) => (
        <div className="row" key={t._id}>
          <div>
            <b>{t.type}</b>
            <p>{date(t.createdAt)}</p>
          </div>
          <div>
            {money(t.amountPaise)}
            <p>Balance {money(t.balancePaise)}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
export function Garage({ data, run, refresh }) {
  const [edit, set] = useState(null);
  function save(e, path, method) {
    e.preventDefault();
    const values = fields(e),
      form = e.currentTarget;
    run(async () => {
      await api(path, values, method);
      await refresh();
      form.reset();
      set(null);
    });
  }
  return (
    <div className="columns">
      <section className="card">
        <h2>Your cars</h2>
        {data.cars.map((c) => (
          <div className="row" key={c._id}>
            <span>
              {c.registration} · {c.model}
            </span>
            <button className="link" onClick={() => set(c)}>
              Edit
            </button>
            <button
              className="link"
              onClick={() => {
                if (confirm("Delete car?"))
                  run(async () => {
                    await api("cars/" + c._id, undefined, "DELETE");
                    set(null);
                    await refresh();
                  });
              }}
            >
              Delete
            </button>
          </div>
        ))}
        <form
          key={edit?._id || "new"}
          onSubmit={(e) =>
            save(e, edit ? "cars/" + edit._id : "cars", edit ? "PUT" : "POST")
          }
        >
          <label>
            Registration
            <input
              required
              name="registration"
              defaultValue={edit?.registration}
            />
          </label>
          <label>
            Model
            <input required name="model" defaultValue={edit?.model} />
          </label>
          <button>{edit ? "Save car" : "Add car"}</button>
          {edit && (
            <button type="button" className="link" onClick={() => set(null)}>
              Cancel
            </button>
          )}
        </form>
      </section>
      <section className="card">
        <h2>Profile</h2>
        <p>
          {data.me.email} · {data.me.role}
        </p>
        <form onSubmit={(e) => save(e, "me", "PATCH")}>
          <label>
            Name
            <input required name="name" defaultValue={data.me.name} />
          </label>
          <button>Save profile</button>
        </form>
      </section>
    </div>
  );
}
export function Gate({ run }) {
  const [result, set] = useState(null);
  return (
    <section className="card">
      <h2>Validate ticket</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const values = fields(e),
            action = e.nativeEvent.submitter.value;
          set(null);
          run(async () => set(await api("gate/" + action, values)));
        }}
      >
        <label>
          Ticket code
          <input name="ticket" required />
        </label>
        <div className="pair">
          <button value="entry">Check in</button>
          <button value="exit">Check out</button>
        </div>
      </form>
      {result && (
        <p>
          {result.registration} · {result.code} · {result.status}
        </p>
      )}
    </section>
  );
}
