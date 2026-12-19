-- MIA Brain V2: add covering indexes for every newly introduced FK lookup path.
-- These are narrow btree indexes; they add no runtime work until queried and do not change data.

create index if not exists action_reviews_action_resident_fk_idx
  on mia_brain.action_reviews(action_id, resident_id);
create index if not exists action_outcomes_action_resident_fk_idx
  on mia_brain.action_outcomes(action_id, resident_id);
create index if not exists cognitive_events_audit_fk_idx
  on mia_brain.cognitive_events(audit_id)
  where audit_id is not null;
create index if not exists cognitive_state_versions_parent_fk_idx
  on mia_brain.cognitive_state_versions(parent_snapshot_id, resident_id, brain_region)
  where parent_snapshot_id is not null;
create index if not exists concept_edges_source_fk_idx
  on mia_brain.concept_edges(source_concept_id, resident_id);
create index if not exists concept_edges_target_fk_idx
  on mia_brain.concept_edges(target_concept_id, resident_id);
create index if not exists goal_events_goal_resident_fk_idx
  on mia_brain.goal_events(goal_id, resident_id);
create index if not exists learning_reviews_snapshot_resident_region_fk_idx
  on mia_brain.learning_reviews(applied_snapshot_id, resident_id, target_region)
  where applied_snapshot_id is not null;
create index if not exists learning_reviews_candidate_resident_region_fk_idx
  on mia_brain.learning_reviews(learning_id, resident_id, target_region);
create index if not exists world_relation_edges_subject_owner_fk_idx
  on mia_brain.world_relation_edges(subject_entity_id, owner_resident_id);
create index if not exists world_relation_edges_object_owner_fk_idx
  on mia_brain.world_relation_edges(object_entity_id, owner_resident_id);
