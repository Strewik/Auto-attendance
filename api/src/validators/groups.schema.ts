import { z } from "zod";
import { paginationQuery } from "./common.schema";

export const createGroupBody = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
});

export const updateGroupBody = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(1000).nullable().optional(),
});

export const listGroupsQuery = paginationQuery;

