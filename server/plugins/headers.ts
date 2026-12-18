import type { NitroAppPlugin } from "nitro/types";
import hsts from "#cutout/hsts";
import { SECURITY_HEADERS, STRICT_CSP } from "../headers.ts";

const headers = { ...SECURITY_HEADERS, ...hsts, "Content-Security-Policy": STRICT_CSP };

// The final response hook also sees errors from Nitro's static-file handler.
const secureResponses: NitroAppPlugin = (app) => {
  app.hooks.hook("response", (response) => {
    for (const [name, value] of Object.entries(headers))
      if (!response.headers.has(name)) response.headers.set(name, value);
  });
};

export default secureResponses;
