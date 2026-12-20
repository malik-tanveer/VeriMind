# Evaluation
## Executed in this environment
All 12 notebooks executed successfully in real IPython kernels via nbclient. Backend pytest: 5 passed. Frontend `npm run build`: passed. These checks establish code-path execution for synthetic fixtures and API behavior.

## Results and limits
The in-notebook toy retrieval fixture reports MRR and Recall@K of 1.0; the tiny synthetic sentiment split reports accuracy and F1 of 1.0; controlled imputation reports MAE 1.25 (mean), 1.50 (median), and 0.00 (KNN). These are synthetic demonstrations with tiny sample sizes and are not real-world performance claims. No real OCR, transformer, spaCy model or public benchmark was evaluated. Model adapters are optional and lazy-loaded. Conflict logic is a transparent candidate check, not a calibrated fact verifier.
