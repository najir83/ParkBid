import React, { useState, useEffect } from "react";
import { api, fields, money } from "../api";
import { MapPin, ArrowRight } from "lucide-react";
const local = (d) =>
  new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export default function Parking({ data, run, refresh, go, operator = false }) {
  const { me, lots, cars } = data;
  const options = lots.filter((l) =>
    operator ? me.role === "ADMIN" || l.ownerId === me.id : l.active,
  );
  const [lot, setLot] = useState(options[0]?._id || ""),
    [floors, setFloors] = useState([]),
    [floor, setFloor] = useState(""),
    [zone, setZone] = useState(""),
    [quote, setQuote] = useState(null),
    [slot, setSlot] = useState(""),
    [slots, setSlots] = useState([]);
  const zones =
    floors
      .find((f) => f._id === floor)
      ?.zones.filter((z) => operator || z.type === "REGULAR") || [];
  const selected = zones.find((z) => z._id === zone);
  const current = options.find((l) => l._id === lot);
  const available = (f) =>
    f?.zones.find((z) => operator || z.type === "REGULAR")?._id || "";
  function choose(f) {
    setFloor(f?._id || "");
    setZone(available(f));
    setQuote(null);
  }
  async function load(key = lot, target = floor, newZone = zone) {
    const list = key ? await api("lots/" + key + "/floors") : [];
    setFloors(list);
    const f = list.find((x) => x._id === target) || list[0];
    choose(f);
    if (f?.zones.some((z) => z._id === newZone)) setZone(newZone);
  }
  useEffect(() => {
    run(() => load(lot, "", ""));
  }, [lot]);
  useEffect(() => {
    if (operator)
      run(async () =>
        setSlots(zone ? await api("zones/" + zone + "/slots") : []),
      );
  }, [zone]);
  function search(e) {
    e.preventDefault();
    const { arrival, duration } = fields(e);
    run(async () => {
      const start = new Date(arrival).toISOString(),
        end = new Date(Date.parse(start) + duration * 60000).toISOString();
      const q = await api(
        "availability?" + new URLSearchParams({ zoneId: zone, start, end }),
      );
      setQuote({ ...q, start, end });
      setSlot(q.suggestedSlot?._id || "");
    });
  }
  function add(path, convert, after, method = "POST") {
    return (e) => {
      e.preventDefault();
      const form = e.currentTarget,
        values = fields(e);
      run(async () => {
        const item = await api(path, convert(values), method);
        if (method === "POST") form.reset();
        await after(item);
      });
    };
  }
  const select = (title, value, list, label, change) => (
    <label>
      {title}
      <select
        aria-label={title}
        value={value}
        onChange={(e) => change(e.target.value)}
        disabled={!list.length}
      >
        {!list.length && <option value="">None available</option>}
        {list.map((item) => (
          <option key={item._id} value={item._id}>
            {label(item)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="columns">
      <section className="card">
        <h2>
          <MapPin /> {operator ? "Parking inventory" : "Choose a location"}
        </h2>
        {select(
          "Parking lot",
          lot,
          options,
          (l) => l.name,
          (v) => {
            setLot(v);
            choose(null);
            setFloors([]);
          },
        )}
        <p>{current?.address || "No parking lots available yet."}</p>
        <div className="pair">
          {select(
            "Floor",
            floor,
            floors,
            (f) => "Level " + f.number,
            (v) => choose(floors.find((f) => f._id === v)),
          )}
          {select(
            "Zone",
            zone,
            zones,
            (z) => z.name,
            (v) => {
              setZone(v);
              setQuote(null);
            },
          )}
        </div>
        {selected?.ratePaise && (
          <p>
            {money(selected.ratePaise)}{" "}
            {selected.pricing === "FLAT" ? "per stay" : "per hour"}
          </p>
        )}
        {operator ? (
          <>
            {current && (
              <details key={lot + floor + zone}>
                <summary>Edit inventory</summary>
                <form
                  onSubmit={add(
                    "lots/" + lot,
                    (v) => ({ ...v, active: v.active === "on" }),
                    refresh,
                    "PUT",
                  )}
                >
                  <label>
                    Lot name
                    <input required name="name" defaultValue={current.name} />
                  </label>
                  <label>
                    Address
                    <input
                      required
                      name="address"
                      defaultValue={current.address}
                    />
                  </label>
                  <label>
                    <span>
                      <input
                        name="active"
                        type="checkbox"
                        defaultChecked={current.active}
                      />{" "}
                      Active
                    </span>
                  </label>
                  <button>Save lot</button>
                </form>
                {floor && (
                  <form
                    onSubmit={add(
                      "floors/" + floor,
                      (v) => ({ number: +v.number }),
                      () => load(),
                      "PATCH",
                    )}
                  >
                    <label>
                      Floor number
                      <input
                        type="number"
                        required
                        name="number"
                        defaultValue={
                          floors.find((f) => f._id === floor)?.number
                        }
                      />
                    </label>
                    <button>Renumber floor</button>
                  </form>
                )}
                {selected?.type === "REGULAR" && (
                  <form
                    onSubmit={add(
                      "zones/" + zone + "/rates",
                      (v) => ({
                        pricing: v.pricing,
                        ratePaise: Math.round(v.rate * 100),
                      }),
                      () => load(),
                      "PUT",
                    )}
                  >
                    <label>
                      Pricing
                      <select name="pricing" defaultValue={selected.pricing}>
                        <option value="HOURLY">Hourly</option>
                        <option value="FLAT">Per stay</option>
                      </select>
                    </label>
                    <label>
                      Rate in ₹
                      <input
                        required
                        name="rate"
                        type="number"
                        min=".01"
                        step=".01"
                        defaultValue={selected.ratePaise / 100}
                      />
                    </label>
                    <button>Save rate</button>
                  </form>
                )}
              </details>
            )}
            {slots.map((s) => (
              <div className="row" key={s._id}>
                <b>
                  {s.code} · {s.occupancy}
                </b>
                <select
                  aria-label={s.code}
                  value={s.status}
                  onChange={(e) => {
                    const status = e.target.value;
                    run(async () => {
                      await api("slots/" + s._id, { status }, "PATCH");
                      setSlots(await api("zones/" + zone + "/slots"));
                    });
                  }}
                >
                  {["ACTIVE", "MAINTENANCE", "DISABLED"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </div>
            ))}
          </>
        ) : (
          <form onSubmit={search} onChange={() => setQuote(null)}>
            <label>
              Arrival · local time
              <input
                type="datetime-local"
                step="1800"
                name="arrival"
                required
                defaultValue={local(
                  new Date(
                    Math.ceil((Date.now() + 600000) / 1800000) * 1800000,
                  ),
                )}
              />
            </label>
            <label>
              Duration
              <select name="duration" defaultValue="90">
                {Array.from({ length: 48 }, (_, i) => (
                  <option key={i} value={(i + 1) * 30}>
                    {(i + 1) / 2} h
                  </option>
                ))}
              </select>
            </label>
            <button disabled={!zone}>
              Check availability <ArrowRight size={18} />
            </button>
          </form>
        )}
      </section>
      {operator ? (
        <section className="card">
          <h2>Add inventory</h2>
          <form
            onSubmit={add(
              "lots",
              (v) => v,
              async (l) => {
                await refresh();
                setLot(l._id);
              },
            )}
          >
            <input name="name" placeholder="Lot name" required />
            <input name="address" placeholder="Address" required />
            <button>Add lot</button>
          </form>
          {lot && (
            <form
              onSubmit={add(
                "lots/" + lot + "/floors",
                (v) => ({ number: +v.number }),
                (f) => load(lot, f._id),
              )}
            >
              <input
                type="number"
                name="number"
                placeholder="Floor number"
                required
              />
              <button>Add floor</button>
            </form>
          )}
          {floor && (
            <form
              onSubmit={add(
                "floors/" + floor + "/zones",
                (v) => ({
                  name: v.name,
                  pricing: "HOURLY",
                  ratePaise: Math.round(v.rate * 100),
                }),
                (z) => load(lot, floor, z._id),
              )}
            >
              <input name="name" placeholder="Zone name" required />
              <input
                name="rate"
                type="number"
                step=".01"
                min=".01"
                placeholder="₹ per hour"
                required
              />
              <button>Add regular zone</button>
            </form>
          )}
          {zone && (
            <form
              onSubmit={add(
                "zones/" + zone + "/slots",
                (v) => v,
                async () => setSlots(await api("zones/" + zone + "/slots")),
              )}
            >
              <input name="code" placeholder="Space code" required />
              <button>Add space</button>
            </form>
          )}
        </section>
      ) : (
        <section className="card">
          <h2>Available spaces</h2>
          {!quote ? (
            <p>
              Choose your arrival and duration to see a live quote. Holds last
              up to five minutes.
            </p>
          ) : !quote.available.length ? (
            <p>No spaces for this time. Try another arrival or zone.</p>
          ) : (
            <>
              <div className="spaces">
                {quote.available.map((s) => (
                  <button
                    key={s._id}
                    aria-pressed={slot === s._id}
                    onClick={() => setSlot(s._id)}
                  >
                    {s.code}
                  </button>
                ))}
              </div>
              <div className="row">
                <span>{quote.minutes} minutes</span>
                <h2>{money(quote.pricePaise)}</h2>
              </div>
              {cars.length ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const { carId } = fields(e);
                    run(async () => {
                      const { start, end, pricePaise } = quote;
                      await api("bookings", {
                        start,
                        end,
                        pricePaise,
                        slotId: slot,
                        carId,
                      });
                      await refresh();
                      go("Bookings");
                    });
                  }}
                >
                  <label>
                    Car
                    <select name="carId">
                      {cars.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.registration} · {c.model}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button>Hold space</button>
                </form>
              ) : (
                <button onClick={() => go("Garage")}>Add your car first</button>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
