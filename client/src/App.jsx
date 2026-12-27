import React, { useEffect, useState } from "react";
import { SquareParking, LogOut, RefreshCw } from "lucide-react";
import { api, money } from "./api";
import SignIn from "./components/SignIn";
import Parking from "./components/Parking";
import Bookings from "./components/Bookings";
import { Garage, Wallet, Gate } from "./components/Account";
const logo = (
  <strong>
    <SquareParking size={34} />
    ParkBid
  </strong>
);
export default function App() {
  const [data, set] = useState(null),
    [page, go] = useState("Find parking"),
    [error, show] = useState(""),
    [busy, wait] = useState(false);
  async function refresh() {
    const [me, cars, lots, wallet, transactions, bookings] = await Promise.all(
      ["me", "cars", "lots", "wallet", "wallet/transactions", "bookings"].map(
        (path) => api(path),
      ),
    );
    set({ me, cars, lots, wallet, transactions, bookings });
  }
  async function run(fn) {
    show("");
    wait(true);
    try {
      await fn();
    } catch (e) {
      show(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (sessionStorage.token) run(refresh);
  }, []);
  const props = { run, refresh, data, go, logo };
  const views = { "Find parking": Parking, Bookings, Wallet, Garage };
  if (data && data.me.role !== "CUSTOMER")
    Object.assign(views, { Inventory: Parking, Gate });
  const View = views[page] || Parking;
  return (
    <>
      {error && (
        <button role="alert" onClick={() => show("")}>
          {error} ×
        </button>
      )}
      <div inert={busy} aria-busy={busy}>
        {!data ? (
          <SignIn {...props} />
        ) : (
          <>
            <header>
              {logo}
              <nav>
                {Object.keys(views).map((k) => (
                  <button
                    className={k === page ? "active" : ""}
                    key={k}
                    onClick={() => {
                      go(k);
                      run(refresh);
                    }}
                  >
                    {k}
                  </button>
                ))}
              </nav>
              <button
                className="link"
                title="Sign out"
                onClick={() => {
                  sessionStorage.removeItem("token");
                  location.reload();
                }}
              >
                <LogOut />
              </button>
            </header>
            <main className="dashboard">
              <small>
                {data.me.name} / {money(data.wallet.availableBalance)}
              </small>
              <div className="row">
                <h1>{page}</h1>
                <button title="Refresh" onClick={() => run(refresh)}>
                  <RefreshCw size={16} />
                </button>
              </div>
              <View key={page} {...props} operator={page === "Inventory"} />
            </main>
          </>
        )}
      </div>
    </>
  );
}
