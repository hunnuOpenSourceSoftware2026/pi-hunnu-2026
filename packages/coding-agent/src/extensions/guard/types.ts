export type GuardRuleId =
	| "sensitive-env"
	| "sensitive-auth"
	| "sensitive-key"
	| "dangerous-rm"
	| "dangerous-git"
	| "shell-read-secret";

export interface GuardDecision {
	blocked: boolean;
	ruleId?: GuardRuleId;
	reason?: string;
}

export interface GuardAuditEntry {
	timestamp: string;
	toolName: string;
	ruleId: GuardRuleId;
	target: string;
	reason: string;
}

export interface GuardState {
	enabled: boolean;
	auditLog: GuardAuditEntry[];
	maxLogEntries: number;
}
