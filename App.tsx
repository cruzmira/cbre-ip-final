
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Header } from './components/Header';
import { Stepper } from './components/Stepper';
import { AuditorStep } from './components/AuditorStep';
import { AnalyticStep } from './components/AnalyticStep';
import { AggregatorStep } from './components/AggregatorStep';
import { runAudit, runAnalysis, runValidator, runPortfolioAnalysis, getApiCallCount, resetApiCallCount } from './services/geminiService';
import { FileWithId, AuditResponse, Step, AnalysisResult, AnalyticResponse } from './types';
import { LoginScreen } from './components/LoginScreen';
import { LandingPage } from './components/LandingPage';
import { ManualScreen } from './components/ManualScreen';
import { AutopilotModal } from './components/AutopilotModal';
import { useAutopilot } from './hooks/useAutopilot';
import { useTranslation } from './i18n/LanguageContext';
import { calculateFinancialDetails } from './utils/financialUtils';
import { getRetryContextPrefix } from './utils/prompts';
import { VirtualOffice } from './components/VirtualOffice/VirtualOffice';
import { BenchmarkStep } from './components/BenchmarkStep';
import { useAgents } from './context/AgentContext';

const MAX_VALIDATOR_RETRIES = 1;
const SESSION_KEY = 'cbre_ip_session_v3'; // Versioned key to invalidate stale data

// Session persistence helpers
const saveSession = (data: any) => {
    try {
        // Don't save File objects — they can't be serialized
        const { files, ...saveable } = data;
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(saveable));
    } catch {
        // sessionStorage full or unavailable
    }
};

const loadSession = (): any | null => {
    try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        // Basic shape validation — reject corrupted sessions
        if (typeof parsed !== 'object' || parsed === null) return null;
        return parsed;
    } catch {
        // Corrupted data — clear it
        try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
        return null;
    }
};

const App: React.FC = () => {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [showLanding, setShowLanding] = useState(true);
    const [view, setView] = useState<'app' | 'manual'>('app');
    const [validatorProgress, setValidatorProgress] = useState<string>('');
    const { t } = useTranslation();
    const { updateAgent } = useAgents();

    const getInitialState = () => {
        // Try to restore from session
        const saved = loadSession();
        if (saved && saved.auditResult) {
            return {
                currentStep: saved.currentStep || Step.Auditor,
                files: [] as FileWithId[], // Files can't be restored from session
                auditResult: saved.auditResult as AuditResponse | null,
                analysisResults: saved.analysisResults || ({} as Record<string, AnalysisResult>),
                isLoading: false,
                error: null as string | null,
                auditDate: saved.auditDate || null as string | null,
                targetYear: saved.targetYear || '2026',
                indexFactor: saved.indexFactor || '1.024',
                uploadProgress: null as { current: number, total: number } | null,
            };
        }
        return {
            currentStep: Step.Auditor,
            files: [] as FileWithId[],
            auditResult: null as AuditResponse | null,
            analysisResults: {} as Record<string, AnalysisResult>,
            isLoading: false,
            error: null as string | null,
            auditDate: null as string | null,
            targetYear: '2026',
            indexFactor: '1.024',
            uploadProgress: null as { current: number, total: number } | null,
        };
    };

    const [state, setState] = useState(getInitialState());

    const { currentStep, files, auditResult, analysisResults, isLoading, error, auditDate, targetYear, indexFactor, uploadProgress } = state;

    // Persist state changes to sessionStorage
    useEffect(() => {
        saveSession(state);
    }, [state]);

    const setFiles = (files: React.SetStateAction<FileWithId[]>) => {
        setState(prevState => ({ ...prevState, files: typeof files === 'function' ? files(prevState.files) : files }));
    };

    const setTargetYear = (year: string) => setState(prevState => ({ ...prevState, targetYear: year }));
    const setIndexFactor = (factor: string) => setState(prevState => ({ ...prevState, indexFactor: factor }));

    const setAuditResult = useCallback((result: AuditResponse) => {
        setState(prev => ({ ...prev, auditResult: result }));
    }, []);

    const setAnalysisResults = useCallback((results: Record<string, AnalysisResult>) => {
        setState(prev => ({ ...prev, analysisResults: results }));
    }, []);

    const setCurrentStep = useCallback((step: Step) => {
        setState(prev => ({ ...prev, currentStep: step }));
    }, []);

    // Autopilot Hook
    const { isAutopilotRunning, autopilotProgress, autopilotStats, activeRelationshipId, runAutopilot } = useAutopilot({
        files,
        auditDate: auditDate || new Date().toISOString().split('T')[0],
        targetYear,
        indexFactor,
        setAuditResult,
        setAnalysisResults,
        setCurrentStep
    });

    const handleReset = () => {
        sessionStorage.removeItem(SESSION_KEY);
        resetApiCallCount();
        setState({
            currentStep: Step.Auditor,
            files: [] as FileWithId[],
            auditResult: null as AuditResponse | null,
            analysisResults: {} as Record<string, AnalysisResult>,
            isLoading: false,
            error: null as string | null,
            auditDate: null as string | null,
            targetYear: '2026',
            indexFactor: '1.024',
            uploadProgress: null as { current: number, total: number } | null,
        });
        setView('app');
    };

    const handleRunAudit = async (auditDate: string) => {
        if (files.length === 0) return;
        setState(prevState => ({ ...prevState, isLoading: true, error: null }));

        try {
            const rawFiles = files.map(f => f.file);
            const result = await runAudit(rawFiles, auditDate);

            const derivedYear = auditDate.split('-')[0];

            const initialAnalysisResults: Record<string, AnalysisResult> = {};
            (result.identified_relationships || []).forEach(rel => {
                initialAnalysisResults[rel.relationship_id] = { status: 'pending', data: null };
            });

            setState(prevState => ({
                ...prevState,
                auditResult: result,
                analysisResults: initialAnalysisResults,
                currentStep: Step.Analytic,
                isLoading: false,
                auditDate: auditDate,
                targetYear: derivedYear,
            }));
        } catch (err) {
            console.error("Audit process failed:", err);
            const errorMessage = err instanceof Error ? err.message : "An unknown error occurred during audit.";
            setState(prevState => ({ ...prevState, isLoading: false, uploadProgress: null, error: errorMessage }));
        }
    };

    const handleRunAnalysis = useCallback(async (relationshipId: string, documentNames: string[]) => {
        setState(prevState => ({
            ...prevState,
            analysisResults: {
                ...prevState.analysisResults,
                [relationshipId]: { status: 'loading', data: null }
            }
        }));

        try {
            const filesToAnalyze = (files || [])
                .filter(f => documentNames.includes(f.file.name))
                .map(f => f.file);

            if (filesToAnalyze.length === 0) {
                throw new Error("No documents selected for analysis (or files not found).");
            }

            if (!auditDate) {
                throw new Error("Audit date is not available for analysis.");
            }

            const resultFromAI = await runAnalysis(filesToAnalyze, targetYear, auditDate, undefined,
                (agent, phase) => {
                    if (phase === 'start') {
                        updateAgent(agent, { status: 'working', currentTask: `Analyzing ${relationshipId}` });
                    } else {
                        updateAgent(agent, { status: 'done', currentTask: 'Complete' });
                    }
                }
            );

            setState(prevState => ({
                ...prevState,
                analysisResults: {
                    ...prevState.analysisResults,
                    [relationshipId]: {
                        status: 'completed',
                        data: resultFromAI.analysis,
                        anomalies: resultFromAI.anomalies.anomalies
                    }
                }
            }));
        } catch (err) {
            console.error(`Analysis for ${relationshipId} failed:`, err);
            const errorMessage = err instanceof Error ? err.message : "An unknown error occurred during analysis.";
            // Mark working agents as error
            ['legal', 'units', 'anomaly'].forEach(id => {
                updateAgent(id, { status: 'error', currentTask: errorMessage });
            });
            setState(prevState => ({
                ...prevState,
                analysisResults: {
                    ...prevState.analysisResults,
                    [relationshipId]: { status: 'error', data: null, error: errorMessage }
                }
            }));
        }
    }, [files, auditDate, targetYear, updateAgent]);

    const handleRunValidator = async () => {
        if (!auditResult) return;

        setState(prev => ({ ...prev, isLoading: true }));
        setValidatorProgress('');

        try {
            const factor = parseFloat(indexFactor) || 1.0;
            const updatedResults = { ...analysisResults };

            const activeRels = (auditResult.identified_relationships || []).filter(r => r.status === 'Active');

            for (let relIdx = 0; relIdx < activeRels.length; relIdx++) {
                const rel = activeRels[relIdx];
                const analysisRes = updatedResults[rel.relationship_id];

                if (analysisRes?.status !== 'completed' || !analysisRes.data) continue;

                let analysisData = analysisRes.data;
                let currentRetry = analysisRes.retryCount || 0;

                if (analysisData.leased_units.length === 0) continue;

                setValidatorProgress(`Validating ${rel.relationship_id} (${relIdx + 1}/${activeRels.length})...`);
                updateAgent('validator', { status: 'working', currentTask: `Validating ${rel.relationship_id}` });

                // --- VALIDATE ALL UNITS (not just the first) ---
                // Aggregate financial data from ALL units for comprehensive validation
                let totalMonthly = 0;
                let totalAnnual = 0;
                let firstFinancials = calculateFinancialDetails(analysisData.leased_units[0], analysisData.summary, factor, auditDate, targetYear);

                for (const unit of analysisData.leased_units) {
                    const unitFinancials = calculateFinancialDetails(unit, analysisData.summary, factor, auditDate, targetYear);
                    if (unitFinancials.monthlyPassingRent) totalMonthly += unitFinancials.monthlyPassingRent;
                    if (unitFinancials.annualPassingRent) totalAnnual += unitFinancials.annualPassingRent;
                }

                const aggregatedRow = {
                    monthly_rent: parseFloat(totalMonthly.toFixed(2)),
                    annual_rent: parseFloat(totalAnnual.toFixed(2)),
                    rent_per_sqm: firstFinancials.rentPerSqm,
                    applied_rule: firstFinancials.appliedRule,
                    total_units_validated: analysisData.leased_units.length
                };

                // Get relevant files for this relationship (using fuzzy matching)
                const rawFiles = files.map(f => f.file);
                const relevantFiles = rawFiles.filter(file =>
                    rel.key_documents.some(docName =>
                        docName.toLowerCase().trim() === file.name.toLowerCase().trim()
                    )
                );
                const filesToValidate = relevantFiles.length > 0 ? relevantFiles : rawFiles;

                // --- Phase: Portfolio Analyst (BEFORE Validator) ---
                // Portfolio data must be available for Validator to verify
                let portfolioResult: any = null;
                try {
                    setValidatorProgress(`Portfolio analysis for ${rel.relationship_id}...`);
                    updateAgent('portfolio', { status: 'working', currentTask: `Analyzing ${rel.relationship_id}` });

                    if (filesToValidate.length > 0 && analysisData) {
                        portfolioResult = await runPortfolioAnalysis(
                            filesToValidate,
                            targetYear,
                            auditDate || new Date().toISOString().split('T')[0],
                            analysisData
                        );

                        updateAgent('portfolio', {
                            status: 'done',
                            currentTask: 'Portfolio analysis complete',
                            trace: portfolioResult.trace
                        });
                    } else {
                        updateAgent('portfolio', { status: 'done', currentTask: 'No documents for portfolio analysis' });
                    }
                } catch (portfolioErr) {
                    console.warn(`Portfolio analysis failed for ${rel.relationship_id}:`, portfolioErr);
                    updateAgent('portfolio', { status: 'error', currentTask: 'Portfolio analysis failed' });
                    // Non-critical — don't block the pipeline
                }

                // --- Phase: Validator (runs AFTER Portfolio) ---
                let validationData = await runValidator(
                    { relationship_id: rel.relationship_id, documents: rel.key_documents, expected_status: rel.status },
                    analysisData,
                    aggregatedRow,
                    firstFinancials.actualIndexFactorUsed ?? 1.0,
                    auditDate,
                    filesToValidate
                );

                // --- FEEDBACK LOOP: On CRITICAL_FAIL, recalculate only (no re-analysis) ---
                if (validationData.validation_status === 'CRITICAL_FAIL' && currentRetry < MAX_VALIDATOR_RETRIES) {
                    try {
                        setValidatorProgress(`Recalculating ${rel.relationship_id} after validation failure...`);
                        console.log(`CRITICAL_FAIL for ${rel.relationship_id}, recalculating (no re-analysis)...`);

                        let retryTotalMonthly = 0;
                        let retryTotalAnnual = 0;
                        let retryFirstFinancials = calculateFinancialDetails(analysisData.leased_units[0], analysisData.summary, factor, auditDate, targetYear);

                        for (const unit of analysisData.leased_units) {
                            const uf = calculateFinancialDetails(unit, analysisData.summary, factor, auditDate, targetYear);
                            if (uf.monthlyPassingRent) retryTotalMonthly += uf.monthlyPassingRent;
                            if (uf.annualPassingRent) retryTotalAnnual += uf.annualPassingRent;
                        }

                        validationData = await runValidator(
                            { relationship_id: rel.relationship_id, documents: rel.key_documents, expected_status: rel.status },
                            analysisData,
                            {
                                monthly_rent: parseFloat(retryTotalMonthly.toFixed(2)),
                                annual_rent: parseFloat(retryTotalAnnual.toFixed(2)),
                                rent_per_sqm: retryFirstFinancials.rentPerSqm,
                                applied_rule: retryFirstFinancials.appliedRule,
                                total_units_validated: analysisData.leased_units.length
                            },
                            retryFirstFinancials.actualIndexFactorUsed ?? 1.0,
                            auditDate,
                            filesToValidate
                        );

                        currentRetry++;
                    } catch (retryErr) {
                        console.warn(`Retry failed for ${rel.relationship_id}, keeping original result:`, retryErr);
                    }
                }

                updatedResults[rel.relationship_id] = {
                    ...analysisRes,
                    data: analysisData,
                    validation: validationData,
                    portfolio: portfolioResult,
                    retryCount: currentRetry
                };
            }

            setValidatorProgress('');
            updateAgent('validator', { status: 'done', currentTask: 'Validation complete' });
            setState(prev => ({
                ...prev,
                analysisResults: updatedResults,
                isLoading: false
            }));

        } catch (err) {
            console.error("Validator error:", err);
            setValidatorProgress('');
            updateAgent('validator', { status: 'error', currentTask: 'Validation failed' });
            setState(prev => ({
                ...prev,
                isLoading: false,
                error: err instanceof Error ? err.message : "Validation failed"
            }));
        }
    };

    const atLeastOneActiveAnalysisCompleted = useMemo(() => {
        if (!auditResult) return false;
        const rels = auditResult.identified_relationships || [];
        const activeRelationships = rels.filter(r => r.status === 'Active');
        if (activeRelationships.length === 0) return true;
        return activeRelationships.some(rel => analysisResults[rel.relationship_id]?.status === 'completed');
    }, [auditResult, analysisResults]);

    const handleContinueToAggregator = () => {
        if (atLeastOneActiveAnalysisCompleted) {
            setState(prevState => ({ ...prevState, currentStep: Step.Aggregator }));
        }
    };

    const renderStep = () => {
        switch (currentStep) {
            case Step.Auditor:
                return (
                    <AuditorStep
                        files={files}
                        setFiles={setFiles}
                        onRunAudit={handleRunAudit}
                        onRunAutopilot={(date) => {
                            const derivedYear = date.split('-')[0];
                            setState(prev => ({ ...prev, auditDate: date, targetYear: derivedYear }));
                            runAutopilot();
                        }}
                        isLoading={isLoading}
                        isAutopilotRunning={isAutopilotRunning} // New prop
                        error={error}
                        uploadProgress={uploadProgress}
                    />
                );
            case Step.Analytic:
                if (auditResult && auditDate) {
                    return <AnalyticStep
                        auditResult={auditResult}
                        originalFiles={files}
                        analysisResults={analysisResults}
                        onRunAnalysis={handleRunAnalysis}
                        onContinue={handleContinueToAggregator}
                        onReset={handleReset}
                        auditDate={auditDate}
                        targetYear={targetYear}
                        setTargetYear={setTargetYear}
                        indexFactor={indexFactor}
                        setIndexFactor={setIndexFactor}
                        activeRelationshipId={activeRelationshipId}
                        isAutopilotRunning={isAutopilotRunning} // New prop
                    />;
                }
                return null;
            case Step.Aggregator:
                if (auditResult) {
                    const relationshipStatusMap = new Map(
                        (auditResult.identified_relationships || []).map(rel => [rel.relationship_id, rel.status])
                    );

                    const activeCompletedResults: Record<string, AnalysisResult> = {};
                    (Object.entries(analysisResults) as [string, AnalysisResult][]).forEach(([key, value]) => {
                        if (relationshipStatusMap.get(key) === 'Active' && value.status === 'completed') {
                            activeCompletedResults[key] = value;
                        }
                    });

                    const indexFactorValue = parseFloat(indexFactor);
                    if (isNaN(indexFactorValue)) {
                        return <p className="text-red-500 text-center">{t('invalidIndexFactor')}</p>;
                    }

                    return (
                        <>
                            <AggregatorStep
                                analysisResults={activeCompletedResults}
                                auditResult={auditResult}
                                tenantName={auditResult.tenant_name || 'Tenant'}
                                onReset={handleReset}
                                indexFactor={indexFactorValue}
                                targetYear={targetYear}
                                onRunValidator={handleRunValidator}
                                isLoading={isLoading}
                                auditDate={auditDate}
                                validatorProgress={validatorProgress}
                                apiCallCount={getApiCallCount()}
                                files={files}
                            />
                            <div className="mt-8 pt-8 border-t border-gray-200 text-center">
                                <button
                                    onClick={() => setCurrentStep(Step.Benchmark)}
                                    className="px-6 py-2 bg-indigo-100 text-indigo-700 font-semibold rounded hover:bg-indigo-200 transition-colors"
                                >
                                    Go to Superhuman Benchmark ➡️
                                </button>
                            </div>
                        </>
                    );
                }
                return null;
            case Step.Benchmark:
                return (
                    <BenchmarkStep
                        files={files}
                        analysisResults={state.analysisResults}
                        auditResult={state.auditResult}
                        onRunBenchmark={async (groundTruthFiles, activeLessons) => {
                            setState(prev => ({ ...prev, isLoading: true }));
                            try {
                                const { runBenchmarkComparison } = await import('./services/geminiService');
                                const { addLessons, recordAccuracyFeedback, addSession } = await import('./utils/benchmarkMemory');
                                const { calculateFinancialDetails } = await import('./utils/financialUtils');

                                // Compute calculator output for each relationship (mirrors AggregatorStep logic)
                                const calculatedFinancials: Record<string, { unit_id: string; unit_type: string; monthly_rent: number; annual_rent: number; indexation_applied: string; rent_per_sqm: number | null; is_rent_free: boolean; applied_rule: string }[]> = {};

                                (Object.entries(state.analysisResults) as [string, AnalysisResult][]).forEach(([relId, ar]) => {
                                    if (ar.status === 'completed' && ar.data?.leased_units) {
                                        calculatedFinancials[relId] = ar.data.leased_units.map((unit: any) => {
                                            const fin = calculateFinancialDetails(
                                                unit,
                                                ar.data!.summary,
                                                parseFloat(state.indexFactor) || 1.0,
                                                state.auditDate,
                                                state.targetYear
                                            );
                                            return {
                                                unit_id: unit.unit_id || unit.unit_type?.value || 'unknown',
                                                unit_type: unit.unit_type?.value || 'unknown',
                                                monthly_rent: fin.monthlyPassingRent || 0,
                                                annual_rent: fin.annualPassingRent || 0,
                                                indexation_applied: fin.indexationPercentageLabel,
                                                rent_per_sqm: fin.rentPerSqm,
                                                is_rent_free: !!fin.isRentFree,
                                                applied_rule: fin.appliedRule
                                            };
                                        });
                                    }
                                });

                                const result = await runBenchmarkComparison(
                                    files.map(f => f.file), // Original
                                    groundTruthFiles,      // Evidence
                                    state.analysisResults, // AI Output (raw extraction + validation)
                                    state.auditResult,     // Context
                                    calculatedFinancials,  // Calculator output (FINAL values)
                                    activeLessons          // Active lessons for effectiveness evaluation
                                );

                                const accuracy = result.overall_score || 0;

                                // Derive human_quality_index if not provided by model
                                if (!result.human_quality_index) {
                                    result.human_quality_index = accuracy > 100 ? 'SUPERHUMAN' : accuracy >= 90 ? 'HUMAN' : 'BELOW_HUMAN';
                                }

                                // Record accuracy feedback for previous lessons
                                await recordAccuracyFeedback(accuracy);

                                // Save NEW learned lessons from this benchmark run
                                let lessonsAdded = 0;
                                let lessonsConflicting = 0;
                                if (result.suggested_prompt_improvements?.length > 0) {
                                    const tenantName = state.auditResult?.tenant_name || 'Unknown';
                                    const { conflicts } = await addLessons(tenantName, result.suggested_prompt_improvements, accuracy);
                                    lessonsAdded = result.suggested_prompt_improvements.length;
                                    lessonsConflicting = conflicts.length;
                                }

                                // Save session history
                                const comparisons = result.comparisons || [];
                                await addSession({
                                    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                                    date: new Date().toISOString(),
                                    tenant: state.auditResult?.tenant_name || 'Unknown',
                                    score: accuracy,
                                    human_quality_index: result.human_quality_index,
                                    total_fields: comparisons.length,
                                    matches: comparisons.filter(c => c.verdict === 'MATCH').length,
                                    ai_errors: comparisons.filter(c => c.verdict === 'AI_ERROR').length,
                                    human_errors: comparisons.filter(c => c.verdict === 'HUMAN_ERROR').length,
                                    lessons_added: lessonsAdded,
                                    lessons_conflicting: lessonsConflicting
                                });

                                setState(prev => ({ ...prev, isLoading: false }));
                                return result;

                            } catch (e) {
                                setState(prev => ({ ...prev, isLoading: false }));
                                throw e;
                            }
                        }}
                        isLoading={isLoading}
                        onReset={handleReset}
                    />
                );
            default:
                return null;
        }
    };

    if (!isAuthenticated) {
        return <LoginScreen onLoginSuccess={() => setIsAuthenticated(true)} />;
    }

    if (showLanding) {
        return <LandingPage onEnterApp={() => setShowLanding(false)} />;
    }



    return (
        <div className="min-h-screen flex flex-col bg-slate-50">
            <AutopilotModal
                isOpen={isAutopilotRunning}
                progressText={autopilotProgress}
                stats={autopilotStats}
            />

            <div className="pointer-events-auto">
                <VirtualOffice />
            </div>

            <Header
                currentView={view}
                onShowApp={() => setView('app')}
                onShowManual={() => setView('manual')}
            />
            <main className="flex-grow container mx-auto px-4 sm:px-6 lg:px-8">
                {view === 'manual' ? (
                    <ManualScreen />
                ) : (
                    <>
                        <Stepper currentStep={currentStep} />
                        <div className="bg-white rounded-xl shadow-lg p-6 sm:p-8 lg:p-10 mb-12">
                            {renderStep()}
                        </div>
                        {currentStep === Step.Analytic && (
                            <div className="text-center mb-12">
                                <button
                                    onClick={handleContinueToAggregator}
                                    disabled={!atLeastOneActiveAnalysisCompleted}
                                    className="px-8 py-3 bg-[#003F2D] text-white font-semibold rounded-lg shadow-md hover:bg-[#002E20] transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed pointer-events-auto"
                                >
                                    {t('continueToAggregator')}
                                </button>
                            </div>
                        )}
                    </>
                )}
            </main>
            <footer className="text-center py-6 text-gray-500 text-sm">
                <p>&copy; {new Date().getFullYear()} CBRE. Powered by Vertex AI.</p>
            </footer>
        </div>
    );
};

export default App;
