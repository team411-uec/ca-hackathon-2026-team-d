import { useEffect, useState } from "react";
import { client } from "../lib/api";

export function HomePage() {
  const [message, setMessage] = useState("");

  useEffect(() => {
    client.api.hello
      .$get()
      .then((res) => res.json())
      .then((data) => setMessage(data.message));
  }, []);

  return (
    <div>
      <h1>Home</h1>
      <p>API: {message}</p>
    </div>
  );
}
