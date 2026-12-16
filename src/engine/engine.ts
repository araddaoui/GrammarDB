import {
  AppliedEditTrace,
  CorrectionCandidate,
  EngineConfig,
  EngineResult,
  GrammarExceptionsSchema,
  ProtectedSpan,
  Rule,
} from './types';
import { findProtectedSpans } from './protectedSpans';
import { segmentSentences } from './segmenter';
import { shouldGuardCandidate } from './guards';
import { analyzeClausesAndDiscourse, extractDependencyCandidates } from './clauseAnalyzer';
import { analyzeConditionals, CONDITIONAL_RULES } from './conditionals';
import { analyzeDanglingModifiers, DANGLING_MODIFIER_RULES } from './danglingModifiers';
import { analyzeSyntaxHarmonies, SYNTAX_HARMONY_RULES } from './syntaxHarmonies';
import { analyzeStyleAndCollocations, STYLE_COLLOCATION_RULES } from './styleAndCollocations';
import { analyzeBroadCoverage } from './broadCoverage';
import { BROAD_COVERAGE_RULES } from './broadCoverageRules';
import { buildCanonicalExceptionPack, buildCanonicalRulePack } from './canonicalPack';
import { RuleStore, tryCreateRuleStore } from './ruleStore';
import { DEFAULT_MIN_AUTO_APPLY_CONFIDENCE } from './policy';
import { decideAutoApply } from './autoApplyPolicy';

export class IdiomOptimaEngine {
  private rules: Rule[];
  private isRulesValid: boolean = true;
  private isExceptionsValid: boolean = true;
  private schemaErrors: string[] = [];
  private readonly ruleStore: RuleStore | null = null;

  constructor(customRules?: Rule[], customExceptions?: GrammarExceptionsSchema) {
    // Build the canonical pack (or an explicit override) and validate on load.
    const pack = customRules
      ? { ...buildCanonicalRulePack(), rules: customRules }
      : buildCanonicalRulePack();
    const exceptions = customExceptions ?? buildCanonicalExceptionPack();

    // Fail closed if malformed: an invalid store yields zero rules.
    const result = tryCreateRuleStore(pack, exceptions);

    this.isRulesValid = result.diagnostics.rules.isValid;
    this.isExceptionsValid = result.diagnostics.exceptions.isValid;

    if (!result.store) {
      this.schemaErrors.push(...result.errors);
      console.error('IdiomOptima rule store validation failed:', result.errors);
      this.rules = [];
      this.ruleStore = null;
    } else {
      this.ruleStore = result.store;
      this.rules = result.store.getRules();
      for (const moduleRules of [
        CONDITIONAL_RULES,
        DANGLING_MODIFIER_RULES,
        SYNTAX_HARMONY_RULES,
        STYLE_COLLOCATION_RULES,
        BROAD_COVERAGE_RULES,
      ]) {
        for (const r of moduleRules) {
          if (!this.rules.some((existing) => existing.id === r.id)) {
            this.rules.push(r);
          }
        }
      }
    }
  }

  public registerRules(extraRules: Rule[]): void {
    for (const er of extraRules) {
      if (!this.rules.some((r) => r.id === er.id)) {
        this.rules.push(er);
      }
    }
  }

  public getRules(): Rule[] {
    return this.rules;
  }

  public getRuleStore(): RuleStore | null {
    return this.ruleStore;
  }

  public getSchemaStatus(): { isValid: boolean; errors: string[] } {
    return {
      isValid: this.isRulesValid && this.isExceptionsValid,
      errors: this.schemaErrors,
    };
  }

  public process(inputText: string, config: EngineConfig): EngineResult {
    const startTime = performance.now();

    // Safe Feature Flag: If engine is disabled, bypass and return original text immediately
    if (config.mode === undefined || (config as any).enabled === false) {
      return {
        originalText: inputText,
        outputText: inputText,
        mode: config.mode || 'autoApply',
        protectedSpans: [],
        candidates: [],
        appliedCandidates: [],
        suggestedCandidates: [],
        suppressedCandidates: [],
        sentencesCount: segmentSentences(inputText).length,
        passesExecuted: 0,
        processingTimeMs: 0,
        hasChanged: false,
      };
    }

    // Fail closed if schema is invalid
    if (!this.isRulesValid || !this.isExceptionsValid) {
      return {
        originalText: inputText,
        outputText: inputText,
        mode: config.mode,
        protectedSpans: [],
        candidates: [],
        appliedCandidates: [],
        suggestedCandidates: [],
        suppressedCandidates: [],
        sentencesCount: segmentSentences(inputText).length,
        passesExecuted: 0,
        processingTimeMs: 0,
        hasChanged: false,
      };
    }

    const maxPasses = config.maxPasses || 3;
    let currentText = inputText;
    let passesExecuted = 0;

    const allCandidates: CorrectionCandidate[] = [];
    const appliedCandidates: CorrectionCandidate[] = [];
    const suggestedCandidates: CorrectionCandidate[] = [];
    const suppressedCandidates: CorrectionCandidate[] = [];
    const editTrace: AppliedEditTrace[] = [];

    // Oscillation detector: track past states to stop loops (EX-LOOP-001)
    const seenStates = new Set<string>();
    seenStates.add(currentText);

    let protectedSpans: ProtectedSpan[] = [];
    let textModifiedInPass = true;

    // Iterative passes capped by maxPasses with loop guard
    while (textModifiedInPass && passesExecuted < maxPasses) {
      passesExecuted++;
      textModifiedInPass = false;

      // 1. Protected-span scan before rule matching
      protectedSpans = findProtectedSpans(
        currentText,
        config.protectQuotes ?? config.skipDirectQuotes ?? true
      );

      // 2. Sentence segmentation
      const sentences = segmentSentences(currentText);

      // 3. Rule matching pass across active enabled rules
      const passCandidates: CorrectionCandidate[] = [];

      for (const rule of this.rules) {
        if (!rule.enabled) continue;

        // Only regex rules can run deterministically without full dependency parser
        if (rule.match.type !== 'regex' || typeof rule.match.pattern !== 'string') {
          continue;
        }

        // Skip L1 transfer rules if opt-in support is not enabled
        if ((rule.category === 'L1-AR' || rule.category === 'L1-FR') && !config.enableL1Support) {
          continue;
        }

        try {
          const caseInsensitive = rule.match.caseInsensitive !== false;
          const flags = (caseInsensitive ? 'i' : '') + 'g';
          const regex = new RegExp(rule.match.pattern, flags);
          let match: RegExpExecArray | null;

          while ((match = regex.exec(currentText)) !== null) {
            const start = match.index;
            const end = match.index + match[0].length;
            const original = match[0];

            // Compute replacement string using template
            const singleFlags = caseInsensitive ? 'i' : undefined;
            let replacementStr = original;
            const currentMatch = match;
            if (typeof rule.replacement === 'string') {
              if (/\$(&|\d)/.test(rule.replacement)) {
                // Populate replacement template from regex match capture groups
                replacementStr = rule.replacement
                  .replace(/\$&/g, currentMatch[0])
                  .replace(/\$(\d)/g, (_, groupIndex) => {
                    const idx = parseInt(groupIndex, 10);
                    return currentMatch[idx] !== undefined ? currentMatch[idx] : `$${groupIndex}`;
                  });
              } else if (!rule.replacement.includes('$')) {
                replacementStr = rule.replacement;
              } else {
                replacementStr = original.replace(new RegExp(rule.match.pattern, singleFlags), rule.replacement);
              }
            }

            // Preserve initial uppercase if original had it and replacement is lowercase
            if (/^[A-Z]/.test(original) && /^[a-z]/.test(replacementStr)) {
              replacementStr = replacementStr.charAt(0).toUpperCase() + replacementStr.slice(1);
            }

            // Preserve a lowercase initial when the match itself was lowercase and
            // mid-sentence. Phrase-level rewrites (e.g. "if they will" -> "If they")
            // must not capitalise a word that was not sentence-initial. The pronoun
            // "I" (and contractions) is the one exception.
            if (
              /^[a-z]/.test(original) &&
              /^[A-Z]/.test(replacementStr) &&
              !/^I(?:['\u2019]|\s|$)/.test(replacementStr)
            ) {
              replacementStr = replacementStr.charAt(0).toLowerCase() + replacementStr.slice(1);
            }

            // Avoid zero-change matches
            if (original === replacementStr) continue;

            const candidate: CorrectionCandidate = {
              ruleId: rule.id,
              start,
              end,
              original,
              replacement: replacementStr,
              confidence: rule.confidence,
              category: rule.category,
              rationale: rule.description,
              provenance: rule.provenance,
            };

            // 4. Exception & Guard Checks
            const guardCheck = shouldGuardCandidate(
              candidate,
              rule,
              currentText,
              protectedSpans,
              config
            );

            if (guardCheck.guarded) {
              candidate.status = 'suppressed_by_guard';
              suppressedCandidates.push(candidate);
              allCandidates.push(candidate);
              continue;
            }

            // Candidate valid for scoring
            passCandidates.push(candidate);
          }
        } catch (err) {
          console.error(`Rule ${rule.id} execution failed:`, err);
        }
      }

      // 3b. Syntactic Dependency & Long-Distance Agreement Candidates
      const depCandidates = extractDependencyCandidates(currentText);
      for (const cand of depCandidates) {
        const rule = this.rules.find((r) => r.id === cand.ruleId);
        if (!rule || !rule.enabled) continue;

        const guardCheck = shouldGuardCandidate(
          cand,
          rule,
          currentText,
          protectedSpans,
          config
        );

        if (guardCheck.guarded) {
          cand.status = 'suppressed_by_guard';
          suppressedCandidates.push(cand);
          allCandidates.push(cand);
          continue;
        }

        passCandidates.push(cand);
      }

      // 3c. Systematic Multi-Clause Conditional Harmonization Candidates
      const condCandidates = analyzeConditionals(currentText);
      for (const cand of condCandidates) {
        const rule = this.rules.find((r) => r.id === cand.ruleId);
        if (!rule || !rule.enabled) continue;

        const guardCheck = shouldGuardCandidate(
          cand,
          rule,
          currentText,
          protectedSpans,
          config
        );

        if (guardCheck.guarded) {
          cand.status = 'suppressed_by_guard';
          suppressedCandidates.push(cand);
          allCandidates.push(cand);
          continue;
        }

        passCandidates.push(cand);
      }

      // 3d. Systematic Dangling Modifier & Agency Inference Candidates
      const danglingCandidates = analyzeDanglingModifiers(currentText);
      for (const cand of danglingCandidates) {
        const rule = this.rules.find((r) => r.id === cand.ruleId);
        if (!rule || !rule.enabled) continue;

        const guardCheck = shouldGuardCandidate(
          cand,
          rule,
          currentText,
          protectedSpans,
          config
        );

        if (guardCheck.guarded) {
          cand.status = 'suppressed_by_guard';
          suppressedCandidates.push(cand);
          allCandidates.push(cand);
          continue;
        }

        passCandidates.push(cand);
      }

      // 3e. Systematic Coordinated Tense, Mandative Subjunctive, Reported Speech & Relative Pronoun Candidates
      const syntaxCandidates = analyzeSyntaxHarmonies(currentText);
      for (const cand of syntaxCandidates) {
        const rule = this.rules.find((r) => r.id === cand.ruleId);
        if (!rule || !rule.enabled) continue;

        const guardCheck = shouldGuardCandidate(
          cand,
          rule,
          currentText,
          protectedSpans,
          config
        );

        if (guardCheck.guarded) {
          cand.status = 'suppressed_by_guard';
          suppressedCandidates.push(cand);
          allCandidates.push(cand);
          continue;
        }

        passCandidates.push(cand);
      }

      // 3f. Systematic Transitive Prepositions, Usage, Collocations, Passive Simplification, Conciseness & Serial Punctuation
      const styleCollocCandidates = analyzeStyleAndCollocations(currentText);
      for (const cand of styleCollocCandidates) {
        const rule = this.rules.find((r) => r.id === cand.ruleId);
        if (!rule || !rule.enabled) continue;

        const guardCheck = shouldGuardCandidate(
          cand,
          rule,
          currentText,
          protectedSpans,
          config
        );

        if (guardCheck.guarded) {
          cand.status = 'suppressed_by_guard';
          suppressedCandidates.push(cand);
          allCandidates.push(cand);
          continue;
        }

        passCandidates.push(cand);
      }

      // 3g. Broad-coverage POS / morphology analyser (spelling, agreement,
      // countability, possessives, adverb formation, parallelism).
      const broadCandidates = analyzeBroadCoverage(currentText, protectedSpans);
      for (const cand of broadCandidates) {
        const rule = this.rules.find((r) => r.id === cand.ruleId);
        if (!rule || !rule.enabled) continue;

        const guardCheck = shouldGuardCandidate(
          cand,
          rule,
          currentText,
          protectedSpans,
          config
        );

        if (guardCheck.guarded) {
          cand.status = 'suppressed_by_guard';
          suppressedCandidates.push(cand);
          allCandidates.push(cand);
          continue;
        }

        passCandidates.push(cand);
      }

      // 5. Candidate scoring & conflict resolution. Auto-eligible candidates
      // win overlaps against suggestion-only candidates: a rule that has been
      // held back by the lifecycle gate must not block a stable correction
      // that covers the same span.
      const minAutoApply =
        config.minAutoApplyConfidence ?? DEFAULT_MIN_AUTO_APPLY_CONFIDENCE;
      const autoApplyDecisions = new Map<
        CorrectionCandidate,
        ReturnType<typeof decideAutoApply>
      >();
      for (const cand of passCandidates) {
        const rule = this.rules.find((r) => r.id === cand.ruleId);
        autoApplyDecisions.set(
          cand,
          decideAutoApply(rule, cand, config, minAutoApply)
        );
      }

      passCandidates.sort((a, b) => {
        const autoA = autoApplyDecisions.get(a)?.eligible ? 1 : 0;
        const autoB = autoApplyDecisions.get(b)?.eligible ? 1 : 0;
        if (autoA !== autoB) return autoB - autoA;
        const ruleA = this.rules.find((r) => r.id === a.ruleId);
        const ruleB = this.rules.find((r) => r.id === b.ruleId);
        const prioA = ruleA?.priority || 0;
        const prioB = ruleB?.priority || 0;
        if (prioB !== prioA) return prioB - prioA;
        return b.confidence - a.confidence;
      });

      // Filter out overlapping candidates
      const nonOverlappingCandidates: CorrectionCandidate[] = [];
      for (const cand of passCandidates) {
        const hasOverlap = nonOverlappingCandidates.some(
          (accepted) => Math.max(cand.start, accepted.start) < Math.min(cand.end, accepted.end)
        );

        if (!hasOverlap) {
          nonOverlappingCandidates.push(cand);
        } else {
          cand.status = 'conflict_dropped';
          suppressedCandidates.push(cand);
          allCandidates.push(cand);
        }
      }

      // 6. Application based on Engine Mode & Confidence thresholds
      const sortedToApply = [...nonOverlappingCandidates].sort((a, b) => b.start - a.start);

      for (const cand of nonOverlappingCandidates) {
        allCandidates.push(cand);

        const rule = this.rules.find((r) => r.id === cand.ruleId);
        const minAutoApply =
          config.minAutoApplyConfidence ?? DEFAULT_MIN_AUTO_APPLY_CONFIDENCE;
        const autoApplyDecision = decideAutoApply(rule, cand, config, minAutoApply);

        if (autoApplyDecision.eligible) {
          cand.status = 'auto_applied';
          appliedCandidates.push(cand);
        } else if (cand.confidence >= 0.90 || config.mode === 'suggest') {
          cand.status = 'suggested';
          suggestedCandidates.push(cand);
        } else {
          cand.status = 'suppressed_by_guard';
          suppressedCandidates.push(cand);
        }
      }

      if (config.mode === 'autoApply' && sortedToApply.length > 0) {
        let mutableText = currentText;
        let appliedInPass = false;
        for (const cand of sortedToApply) {
          if (cand.status === 'auto_applied') {
            editTrace.push({
              ruleId: cand.ruleId,
              pass: passesExecuted,
              start: cand.start,
              end: cand.end,
              original: cand.original,
              replacement: cand.replacement,
            });
            mutableText =
              mutableText.slice(0, cand.start) +
              cand.replacement +
              mutableText.slice(cand.end);
            appliedInPass = true;
          }
        }

        // Only an actual edit can oscillate. A pass that merely re-proposes
        // suggestions leaves the text identical and must not trip the guard.
        if (appliedInPass) {
          // Loop / oscillation detection (EX-LOOP-001)
          if (seenStates.has(mutableText)) {
            // Detected oscillation or duplicate loop state: halt passes immediately
            console.warn('EX-LOOP-001 fired: Detected edit oscillation/loop. Halting execution pass.');
            break;
          }

          seenStates.add(mutableText);
          currentText = mutableText;
          textModifiedInPass = true;
        }
      }
    }

    const duration = performance.now() - startTime;
    const { clauses, escalations, advisories } = analyzeClausesAndDiscourse(currentText);

    // Suggested candidates do not change the text, so later passes re-propose
    // them. De-duplicate by rule + span + replacement before returning.
    const dedupe = (candidates: CorrectionCandidate[]): CorrectionCandidate[] => {
      // Applied edits are keyed by span (the same typo can legitimately occur
      // twice). Suggestions are re-proposed every pass, so key them by text and
      // keep the latest offsets, which refer to the final text.
      const byKey = new Map<string, CorrectionCandidate>();
      for (const candidate of candidates) {
        const key =
          candidate.status === 'auto_applied'
            ? `${candidate.ruleId}:applied:${candidate.start}:${candidate.end}:${candidate.replacement}`
            : `${candidate.ruleId}:${candidate.status}:${candidate.original}:${candidate.replacement}`;
        byKey.set(key, candidate);
      }
      return [...byKey.values()].sort((a, b) => a.start - b.start);
    };

    return {
      originalText: inputText,
      outputText: config.mode === 'shadow' ? inputText : currentText,
      mode: config.mode,
      protectedSpans,
      candidates: dedupe(allCandidates),
      appliedCandidates: dedupe(appliedCandidates),
      suggestedCandidates: dedupe(suggestedCandidates),
      suppressedCandidates: dedupe(suppressedCandidates),
      sentencesCount: segmentSentences(inputText).length,
      passesExecuted,
      processingTimeMs: Math.round(duration * 100) / 100,
      hasChanged: inputText !== currentText,
      editTrace,
      clauses,
      discourseEscalations: escalations,
      stylisticAdvisories: advisories,
    };
  }
}
