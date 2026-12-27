export async function api(path, body, method = body ? "POST" : "GET") {
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + sessionStorage.token,
    },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && sessionStorage.token) {
      sessionStorage.removeItem("token");
      location.reload();
    }
    throw Error(data.issues?.[0]?.message || data.error);
  }
  return data.data;
}
export const money = (n) =>
  (n / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
  });
export const date = (value) =>
  new Date(value).toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const fields = (e) => Object.fromEntries(new FormData(e.currentTarget));
