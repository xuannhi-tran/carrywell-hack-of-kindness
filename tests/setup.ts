import { afterEach } from "vitest";
import { resetBreakers } from "@/lib/ai/breaker";

afterEach(() => resetBreakers());
