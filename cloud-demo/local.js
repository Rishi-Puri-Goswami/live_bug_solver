import express from "express";
import { createDemo } from "./lib/app.js";
import { fileURLToPath } from "node:url";
const { app } = createDemo();
app.use(express.static(fileURLToPath(new URL("./public/", import.meta.url))));
app.listen(Number(process.env.PORT || 3100), "127.0.0.1", (error) => {
  if (error) throw error;
  console.log(
    "Cloud demo listening on http://127.0.0.1:" + (process.env.PORT || 3100),
  );
});
