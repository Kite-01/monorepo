import { KiteError, type Kite } from "@kite-01/sdk";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import spec from "../../../openapi/kite.json";
import * as schemas from "./gen/zod.gen";

type Operation = {
  operationId: string;
  summary?: string;
  parameters?: {
    in: string;
    required?: boolean;
  }[];
};

type Call = (options: object) => Promise<{
  data: unknown;
}>;

const generated = schemas as unknown as Record<string, z.ZodType>;

const pascal = (id: string) => {
  return id.replace(/(^|\.)(\w)/g, (_, _dot, c: string) => c.toUpperCase());
};

const snake = (id: string) => {
  return id.replace(/\./g, "_").replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
};

const json = (data: unknown) => {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data),
      },
    ],
  };
};

const structured = (data: object) => {
  return {
    ...json(data),
    structuredContent: data as Record<string, unknown>,
  };
};

const outputSchema = (operation: Operation) => {
  const response = generated[`z${pascal(operation.operationId)}Response`];
  if (operation.operationId !== "paymentLinks.create") {
    return response;
  }

  return (response as z.ZodObject).extend({
    url: z.url(),
  });
};

const inputSchema = (operation: Operation) => {
  const name = pascal(operation.operationId);
  const path = generated[`z${name}Path`];
  const query = generated[`z${name}Query`];
  const body = generated[`z${name}Body`];
  const queryRequired = operation.parameters?.some(
    (parameter) => parameter.in === "query" && parameter.required,
  );

  return z.object({
    ...(path && { path }),
    ...(query && { query: queryRequired ? query : query.optional() }),
    ...(body && { body }),
  });
};

export const operations = Object.entries(spec.paths).flatMap(
  ([path, methods]) => {
    return Object.entries(methods as Record<string, Operation>).map(
      ([method, operation]) => {
        return {
          path,
          method,
          ...operation,
        };
      },
    );
  },
);

export const registerTools = (
  server: McpServer,
  kite: Kite,
  baseUrl: string,
) => {
  for (const operation of operations) {
    const [group, action] = operation.operationId.split(".") as [
      string,
      string,
    ];

    const api = (kite as unknown as Record<string, Record<string, Call>>)[
      group
    ]!;

    server.registerTool(
      snake(operation.operationId),
      {
        description: `${operation.summary}: ${operation.method.toUpperCase()} ${operation.path}`,
        inputSchema: inputSchema(operation),
        outputSchema: outputSchema(operation),
        annotations: {
          readOnlyHint: operation.method === "get",
          destructiveHint: operation.method === "delete",
        },
      },

      async (options) => {
        try {
          const { data } = (await api[action]!.call(api, options)) as {
            data: object;
          };

          if (operation.operationId !== "paymentLinks.create") {
            return structured(data);
          }

          const { id } = data as {
            id: string;
          };

          return structured({
            ...data,
            url: new URL(`/pay/${id}`, baseUrl).href,
          });
        } catch (error) {
          if (!(error instanceof KiteError)) {
            throw error;
          }

          const { status, code, message } = error;
          return {
            ...json({ status, code, message }),
            isError: true,
          };
        }
      },
    );
  }
};
