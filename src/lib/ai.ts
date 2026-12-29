import { CloudAiAdapter } from "./adapters/cloudAi";
import { LocalAiAdapter } from "./adapters/localAi";
import { CLOUD } from "../platform";
import type { AiAdapter } from "./ports/ai";

export const ai: AiAdapter = CLOUD ? new CloudAiAdapter() : new LocalAiAdapter();
