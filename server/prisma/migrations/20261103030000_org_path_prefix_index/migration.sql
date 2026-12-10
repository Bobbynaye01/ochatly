-- Recherche par préfixe dans l'arbre (« supnum.rss.% ») : index dédié.
CREATE INDEX "org_units_path_prefix_idx" ON "org_units" ("path" text_pattern_ops);
