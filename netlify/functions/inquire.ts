// Netlify adapter for the same handler, so both hosts serve /api/inquire.
import { handle, type Env } from "../../functions/api/inquire";

export default (request: Request, context: { ip: string }) => handle(request, process.env as Env, context.ip);

export const config = { path: "/api/inquire" };
