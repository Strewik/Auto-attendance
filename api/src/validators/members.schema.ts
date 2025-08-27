import { z } from "zod";
import { objectId, paginationQuery } from "./common.schema";

export const createMemberBody = z.object({
  group: objectId.optional(),
  externalId: z.string().min(1).max(200).optional(),
  firstName: z.string().min(1).max(200),
  lastName: z.string().min(1).max(200),
  email: z.string().email().optional(),
  phone: z.string().min(5).max(50).optional(),
});

export const updateMemberBody = z.object({
  group: objectId.nullable().optional(),
  externalId: z.string().min(1).max(200).nullable().optional(),
  firstName: z.string().min(1).max(200).optional(),
  lastName: z.string().min(1).max(200).optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().min(5).max(50).nullable().optional(),
});

export const listMembersQuery = paginationQuery.extend({
  group: objectId.optional(),
  q: z.string().optional(),
});

