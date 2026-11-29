import { defineConfig } from "@hey-api/openapi-ts";

export default defineConfig({
  input: "../../openapi/kite.json",
  output: "src/gen",
  plugins: ["zod"],
  logs: {
    file: false,
  },
});
