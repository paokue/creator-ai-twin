
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "alarms": {
                  Row: {
                    "created_at": string | null,"days_of_week": (number)[],"delivery": string,"id": string,"is_active": boolean | null,"lang": string,"local_time": string,"max_duration_seconds": number | null,"max_retries": number | null,"next_fire_at": string,"relationship_id": string,"snooze_minutes": number | null,"timezone": string,"topic": string | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"days_of_week": (number)[],"delivery"?: string,"id"?: string,"is_active"?: boolean | null,"lang"?: string,"local_time": string,"max_duration_seconds"?: number | null,"max_retries"?: number | null,"next_fire_at": string,"relationship_id": string,"snooze_minutes"?: number | null,"timezone": string,"topic"?: string | null,"updated_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"days_of_week"?: (number)[],"delivery"?: string,"id"?: string,"is_active"?: boolean | null,"lang"?: string,"local_time"?: string,"max_duration_seconds"?: number | null,"max_retries"?: number | null,"next_fire_at"?: string,"relationship_id"?: string,"snooze_minutes"?: number | null,"timezone"?: string,"topic"?: string | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "alarms_relationship_id_fkey"
      columns: ["relationship_id"]
isOneToOne: false
      referencedRelation: "fan_creator_relationships"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string | null,"id": number,"metadata": Json | null,"target_id": string | null,"target_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string | null,"id"?: number,"metadata"?: Json | null,"target_id"?: string | null,"target_type"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string | null,"id"?: number,"metadata"?: Json | null,"target_id"?: string | null,"target_type"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"availability_rules": {
                  Row: {
                    "buffer_minutes": number,"call_mode": string | null,"created_at": string | null,"creator_id": string,"currency": string,"date": string | null,"end_local": string | null,"id": string,"kind": string,"price_minor": number,"slot_minutes": number,"start_local": string | null,"timezone": string,"updated_at": string | null,"weekday": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "buffer_minutes"?: number,"call_mode"?: string | null,"created_at"?: string | null,"creator_id": string,"currency"?: string,"date"?: string | null,"end_local"?: string | null,"id"?: string,"kind": string,"price_minor": number,"slot_minutes"?: number,"start_local"?: string | null,"timezone": string,"updated_at"?: string | null,"weekday"?: number | null
                  }
                  Update: {
                    "buffer_minutes"?: number,"call_mode"?: string | null,"created_at"?: string | null,"creator_id"?: string,"currency"?: string,"date"?: string | null,"end_local"?: string | null,"id"?: string,"kind"?: string,"price_minor"?: number,"slot_minutes"?: number,"start_local"?: string | null,"timezone"?: string,"updated_at"?: string | null,"weekday"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_rules_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "availability_rules_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    }
                  ]
                },"bookings": {
                  Row: {
                    "created_at": string | null,"creator_id": string,"currency": string,"ends_at": string,"fan_id": string,"hold_expires_at": string | null,"id": string,"payment_id": string | null,"price_minor": number,"starts_at": string,"status": string,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"creator_id": string,"currency": string,"ends_at": string,"fan_id": string,"hold_expires_at"?: string | null,"id"?: string,"payment_id"?: string | null,"price_minor": number,"starts_at": string,"status"?: string,"updated_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"creator_id"?: string,"currency"?: string,"ends_at"?: string,"fan_id"?: string,"hold_expires_at"?: string | null,"id"?: string,"payment_id"?: string | null,"price_minor"?: number,"starts_at"?: string,"status"?: string,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    },{
      foreignKeyName: "bookings_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"call_content": {
                  Row: {
                    "call_id": string,"created_at": string,"greeting": string,"greeting_media": string | null,"intro": string,"intro_media": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "call_id": string,"created_at"?: string,"greeting": string,"greeting_media"?: string | null,"intro": string,"intro_media"?: string | null
                  }
                  Update: {
                    "call_id"?: string,"created_at"?: string,"greeting"?: string,"greeting_media"?: string | null,"intro"?: string,"intro_media"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "call_content_call_id_fkey"
      columns: ["call_id"]
isOneToOne: true
      referencedRelation: "calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "call_content_greeting_media_fkey"
      columns: ["greeting_media"]
isOneToOne: false
      referencedRelation: "generated_media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "call_content_intro_media_fkey"
      columns: ["intro_media"]
isOneToOne: false
      referencedRelation: "generated_media"
      referencedColumns: ["id"]
    }
                  ]
                },"calls": {
                  Row: {
                    "alarm_id": string | null,"booking_id": string | null,"created_at": string | null,"credits_charged": number | null,"disclosure_played": boolean | null,"due_at": string | null,"duration_seconds": number | null,"ended_at": string | null,"error": string | null,"id": string,"livekit_room": string | null,"relationship_id": string | null,"ring_at": string | null,"snoozes": number,"started_at": string | null,"status": string,"twilio_call_sid": string | null,"type": string,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alarm_id"?: string | null,"booking_id"?: string | null,"created_at"?: string | null,"credits_charged"?: number | null,"disclosure_played"?: boolean | null,"due_at"?: string | null,"duration_seconds"?: number | null,"ended_at"?: string | null,"error"?: string | null,"id"?: string,"livekit_room"?: string | null,"relationship_id"?: string | null,"ring_at"?: string | null,"snoozes"?: number,"started_at"?: string | null,"status"?: string,"twilio_call_sid"?: string | null,"type": string,"updated_at"?: string | null
                  }
                  Update: {
                    "alarm_id"?: string | null,"booking_id"?: string | null,"created_at"?: string | null,"credits_charged"?: number | null,"disclosure_played"?: boolean | null,"due_at"?: string | null,"duration_seconds"?: number | null,"ended_at"?: string | null,"error"?: string | null,"id"?: string,"livekit_room"?: string | null,"relationship_id"?: string | null,"ring_at"?: string | null,"snoozes"?: number,"started_at"?: string | null,"status"?: string,"twilio_call_sid"?: string | null,"type"?: string,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "calls_alarm_id_fkey"
      columns: ["alarm_id"]
isOneToOne: false
      referencedRelation: "alarms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calls_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calls_relationship_id_fkey"
      columns: ["relationship_id"]
isOneToOne: false
      referencedRelation: "fan_creator_relationships"
      referencedColumns: ["id"]
    }
                  ]
                },"chat_sharing_log": {
                  Row: {
                    "created_at": string,"granted": boolean,"id": number,"relationship_id": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted": boolean,"id"?: never,"relationship_id": string,"version": string
                  }
                  Update: {
                    "created_at"?: string,"granted"?: boolean,"id"?: never,"relationship_id"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "chat_sharing_log_relationship_id_fkey"
      columns: ["relationship_id"]
isOneToOne: false
      referencedRelation: "fan_creator_relationships"
      referencedColumns: ["id"]
    }
                  ]
                },"consents": {
                  Row: {
                    "consent_type": string,"consent_version": string,"created_at": string | null,"granted": boolean,"id": string,"ip": unknown,"profile_id": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_type": string,"consent_version": string,"created_at"?: string | null,"granted": boolean,"id"?: string,"ip"?: unknown,"profile_id": string,"user_agent"?: string | null
                  }
                  Update: {
                    "consent_type"?: string,"consent_version"?: string,"created_at"?: string | null,"granted"?: boolean,"id"?: string,"ip"?: unknown,"profile_id"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "consents_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "ai_paused_at": string | null,"ai_paused_reason": string | null,"ai_typing_at": string | null,"created_at": string | null,"fan_last_read_at": string | null,"id": string,"last_disclosure_at": string | null,"relationship_id": string,"summary": string | null,"summary_updated_at": string | null,"team_last_read_at": string | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_paused_at"?: string | null,"ai_paused_reason"?: string | null,"ai_typing_at"?: string | null,"created_at"?: string | null,"fan_last_read_at"?: string | null,"id"?: string,"last_disclosure_at"?: string | null,"relationship_id": string,"summary"?: string | null,"summary_updated_at"?: string | null,"team_last_read_at"?: string | null,"updated_at"?: string | null
                  }
                  Update: {
                    "ai_paused_at"?: string | null,"ai_paused_reason"?: string | null,"ai_typing_at"?: string | null,"created_at"?: string | null,"fan_last_read_at"?: string | null,"id"?: string,"last_disclosure_at"?: string | null,"relationship_id"?: string,"summary"?: string | null,"summary_updated_at"?: string | null,"team_last_read_at"?: string | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_relationship_id_fkey"
      columns: ["relationship_id"]
isOneToOne: true
      referencedRelation: "fan_creator_relationships"
      referencedColumns: ["id"]
    }
                  ]
                },"creator_assets": {
                  Row: {
                    "byte_size": number | null,"challenge_id": string | null,"checked_by": string | null,"content_type": string | null,"created_at": string | null,"creator_id": string,"duration_seconds": number | null,"face_match_similarity": number | null,"id": string,"kind": string,"rejection_reason": string | null,"speaker_match_score": number | null,"status": string,"storage_path": string,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "byte_size"?: number | null,"challenge_id"?: string | null,"checked_by"?: string | null,"content_type"?: string | null,"created_at"?: string | null,"creator_id": string,"duration_seconds"?: number | null,"face_match_similarity"?: number | null,"id"?: string,"kind": string,"rejection_reason"?: string | null,"speaker_match_score"?: number | null,"status"?: string,"storage_path": string,"updated_at"?: string | null
                  }
                  Update: {
                    "byte_size"?: number | null,"challenge_id"?: string | null,"checked_by"?: string | null,"content_type"?: string | null,"created_at"?: string | null,"creator_id"?: string,"duration_seconds"?: number | null,"face_match_similarity"?: number | null,"id"?: string,"kind"?: string,"rejection_reason"?: string | null,"speaker_match_score"?: number | null,"status"?: string,"storage_path"?: string,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "creator_assets_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "voice_phrase_challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "creator_assets_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "creator_assets_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    }
                  ]
                },"creator_earnings": {
                  Row: {
                    "created_at": string | null,"creator_id": string,"currency": string,"gross_minor": number,"id": string,"net_minor": number,"payment_id": string | null,"payout_status": string | null,"platform_fee_minor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"creator_id": string,"currency": string,"gross_minor": number,"id"?: string,"net_minor": number,"payment_id"?: string | null,"payout_status"?: string | null,"platform_fee_minor": number
                  }
                  Update: {
                    "created_at"?: string | null,"creator_id"?: string,"currency"?: string,"gross_minor"?: number,"id"?: string,"net_minor"?: number,"payment_id"?: string | null,"payout_status"?: string | null,"platform_fee_minor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "creator_earnings_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "creator_earnings_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    },{
      foreignKeyName: "creator_earnings_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"creator_faq": {
                  Row: {
                    "answer": string,"created_at": string | null,"creator_id": string,"embedding": string | null,"id": string,"question": string,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"created_at"?: string | null,"creator_id": string,"embedding"?: string | null,"id"?: string,"question": string,"updated_at"?: string | null
                  }
                  Update: {
                    "answer"?: string,"created_at"?: string | null,"creator_id"?: string,"embedding"?: string | null,"id"?: string,"question"?: string,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "creator_faq_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "creator_faq_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    }
                  ]
                },"creator_marks": {
                  Row: {
                    "created_at": string,"creator_id": string,"fan_id": string,"id": number,"kind": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"creator_id": string,"fan_id": string,"id"?: never,"kind": string
                  }
                  Update: {
                    "created_at"?: string,"creator_id"?: string,"fan_id"?: string,"id"?: never,"kind"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "creator_marks_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "creator_marks_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    },{
      foreignKeyName: "creator_marks_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"creators": {
                  Row: {
                    "bio": string | null,"category": string | null,"commission_bps": number,"created_at": string | null,"handle": string,"id": string,"id_document_verified_at": string | null,"payout_enabled": boolean | null,"professional_name": string | null,"profile_id": string,"reference_face_s3_key": string | null,"stripe_account_id": string | null,"updated_at": string | null,"verification_retry_from": string | null,"verification_status": string,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bio"?: string | null,"category"?: string | null,"commission_bps"?: number,"created_at"?: string | null,"handle": string,"id"?: string,"id_document_verified_at"?: string | null,"payout_enabled"?: boolean | null,"professional_name"?: string | null,"profile_id": string,"reference_face_s3_key"?: string | null,"stripe_account_id"?: string | null,"updated_at"?: string | null,"verification_retry_from"?: string | null,"verification_status"?: string,"verified_at"?: string | null
                  }
                  Update: {
                    "bio"?: string | null,"category"?: string | null,"commission_bps"?: number,"created_at"?: string | null,"handle"?: string,"id"?: string,"id_document_verified_at"?: string | null,"payout_enabled"?: boolean | null,"professional_name"?: string | null,"profile_id"?: string,"reference_face_s3_key"?: string | null,"stripe_account_id"?: string | null,"updated_at"?: string | null,"verification_retry_from"?: string | null,"verification_status"?: string,"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "creators_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"credit_ledger": {
                  Row: {
                    "created_at": string | null,"delta": number,"fan_id": string,"id": string,"reason": string,"ref_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"delta": number,"fan_id": string,"id"?: string,"reason": string,"ref_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"delta"?: number,"fan_id"?: string,"id"?: string,"reason"?: string,"ref_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_ledger_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fan_creator_relationships": {
                  Row: {
                    "created_at": string | null,"creator_id": string,"creator_reads_from": string | null,"fan_id": string,"free_messages_remaining": number,"id": string,"is_blocked": boolean | null,"last_interaction_at": string | null,"nickname_for_fan": string | null,"sharing_decided_at": string | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"creator_id": string,"creator_reads_from"?: string | null,"fan_id": string,"free_messages_remaining"?: number,"id"?: string,"is_blocked"?: boolean | null,"last_interaction_at"?: string | null,"nickname_for_fan"?: string | null,"sharing_decided_at"?: string | null,"updated_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"creator_id"?: string,"creator_reads_from"?: string | null,"fan_id"?: string,"free_messages_remaining"?: number,"id"?: string,"is_blocked"?: boolean | null,"last_interaction_at"?: string | null,"nickname_for_fan"?: string | null,"sharing_decided_at"?: string | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "fan_creator_relationships_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fan_creator_relationships_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    },{
      foreignKeyName: "fan_creator_relationships_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fan_memories": {
                  Row: {
                    "category": string | null,"content": string,"created_at": string | null,"embedding": string | null,"expires_at": string | null,"id": string,"importance": number | null,"relationship_id": string,"source_message_id": string | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"content": string,"created_at"?: string | null,"embedding"?: string | null,"expires_at"?: string | null,"id"?: string,"importance"?: number | null,"relationship_id": string,"source_message_id"?: string | null,"updated_at"?: string | null
                  }
                  Update: {
                    "category"?: string | null,"content"?: string,"created_at"?: string | null,"embedding"?: string | null,"expires_at"?: string | null,"id"?: string,"importance"?: number | null,"relationship_id"?: string,"source_message_id"?: string | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "fan_memories_relationship_id_fkey"
      columns: ["relationship_id"]
isOneToOne: false
      referencedRelation: "fan_creator_relationships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fan_memories_source_message_id_fkey"
      columns: ["source_message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    }
                  ]
                },"fan_selfies": {
                  Row: {
                    "checked_by": string,"created_at": string,"fan_id": string,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_by": string,"created_at"?: string,"fan_id": string,"storage_path": string
                  }
                  Update: {
                    "checked_by"?: string,"created_at"?: string,"fan_id"?: string,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fan_selfies_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fan_uploads": {
                  Row: {
                    "created_at": string,"fan_id": string,"height": number | null,"id": string,"storage_path": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fan_id": string,"height"?: number | null,"id"?: string,"storage_path": string,"width"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"fan_id"?: string,"height"?: number | null,"id"?: string,"storage_path"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "fan_uploads_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"generated_media": {
                  Row: {
                    "build_id": string | null,"c2pa_manifest_id": string | null,"cost_usd": number | null,"created_at": string | null,"error": string | null,"face_similarity": number | null,"fan_id": string | null,"fan_similarity": number | null,"has_visible_ai_badge": boolean,"id": string,"is_cached_variant": boolean | null,"kind": string,"message_id": string | null,"moderation_status": string,"prompt": string | null,"scene_id": string | null,"situation": string | null,"status": string,"storage_path": string | null,"twin_id": string,"with_fan": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "build_id"?: string | null,"c2pa_manifest_id"?: string | null,"cost_usd"?: number | null,"created_at"?: string | null,"error"?: string | null,"face_similarity"?: number | null,"fan_id"?: string | null,"fan_similarity"?: number | null,"has_visible_ai_badge"?: boolean,"id"?: string,"is_cached_variant"?: boolean | null,"kind": string,"message_id"?: string | null,"moderation_status"?: string,"prompt"?: string | null,"scene_id"?: string | null,"situation"?: string | null,"status"?: string,"storage_path"?: string | null,"twin_id": string,"with_fan"?: boolean
                  }
                  Update: {
                    "build_id"?: string | null,"c2pa_manifest_id"?: string | null,"cost_usd"?: number | null,"created_at"?: string | null,"error"?: string | null,"face_similarity"?: number | null,"fan_id"?: string | null,"fan_similarity"?: number | null,"has_visible_ai_badge"?: boolean,"id"?: string,"is_cached_variant"?: boolean | null,"kind"?: string,"message_id"?: string | null,"moderation_status"?: string,"prompt"?: string | null,"scene_id"?: string | null,"situation"?: string | null,"status"?: string,"storage_path"?: string | null,"twin_id"?: string,"with_fan"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "generated_media_build_id_fkey"
      columns: ["build_id"]
isOneToOne: false
      referencedRelation: "identity_builds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "generated_media_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "generated_media_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "generated_media_scene_id_fkey"
      columns: ["scene_id"]
isOneToOne: false
      referencedRelation: "scene_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "generated_media_twin_id_fkey"
      columns: ["twin_id"]
isOneToOne: false
      referencedRelation: "twins"
      referencedColumns: ["id"]
    }
                  ]
                },"identity_builds": {
                  Row: {
                    "creator_id": string,"error": string | null,"finished_at": string | null,"id": string,"provider": string,"provider_ref": string | null,"result": Json | null,"source_ids": (string)[],"started_at": string,"status": string,"system": string,"queue_build_removal": undefined | null
                  }
                  ComputedFields: "queue_build_removal"
                  Insert: {
                    "creator_id": string,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"provider": string,"provider_ref"?: string | null,"result"?: Json | null,"source_ids": (string)[],"started_at"?: string,"status"?: string,"system": string
                  }
                  Update: {
                    "creator_id"?: string,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"provider"?: string,"provider_ref"?: string | null,"result"?: Json | null,"source_ids"?: (string)[],"started_at"?: string,"status"?: string,"system"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "identity_builds_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "identity_builds_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    }
                  ]
                },"identity_verifications": {
                  Row: {
                    "created_at": string | null,"creator_id": string,"id": string,"id_document_match_similarity": number | null,"liveness_confidence": number | null,"liveness_session_id": string | null,"provider": string,"raw_result": Json | null,"result": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"creator_id": string,"id"?: string,"id_document_match_similarity"?: number | null,"liveness_confidence"?: number | null,"liveness_session_id"?: string | null,"provider": string,"raw_result"?: Json | null,"result": string
                  }
                  Update: {
                    "created_at"?: string | null,"creator_id"?: string,"id"?: string,"id_document_match_similarity"?: number | null,"liveness_confidence"?: number | null,"liveness_session_id"?: string | null,"provider"?: string,"raw_result"?: Json | null,"result"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "identity_verifications_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "identity_verifications_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "attachment_mime": string | null,"attachment_path": string | null,"content": string | null,"conversation_id": string,"created_at": string | null,"credits_charged": number | null,"id": string,"is_ai_generated": boolean,"kind": Database["public"]['Enums']["message_kind"],"media_id": string | null,"moderation_labels": Json | null,"moderation_status": string | null,"sender": Database["public"]['Enums']["message_sender"],"tokens_in": number | null,"tokens_out": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_mime"?: string | null,"attachment_path"?: string | null,"content"?: string | null,"conversation_id": string,"created_at"?: string | null,"credits_charged"?: number | null,"id"?: string,"is_ai_generated": boolean,"kind"?: Database["public"]['Enums']["message_kind"],"media_id"?: string | null,"moderation_labels"?: Json | null,"moderation_status"?: string | null,"sender": Database["public"]['Enums']["message_sender"],"tokens_in"?: number | null,"tokens_out"?: number | null
                  }
                  Update: {
                    "attachment_mime"?: string | null,"attachment_path"?: string | null,"content"?: string | null,"conversation_id"?: string,"created_at"?: string | null,"credits_charged"?: number | null,"id"?: string,"is_ai_generated"?: boolean,"kind"?: Database["public"]['Enums']["message_kind"],"media_id"?: string | null,"moderation_labels"?: Json | null,"moderation_status"?: string | null,"sender"?: Database["public"]['Enums']["message_sender"],"tokens_in"?: number | null,"tokens_out"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_media_id_fkey"
      columns: ["media_id"]
isOneToOne: false
      referencedRelation: "generated_media"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_events": {
                  Row: {
                    "action": string,"created_at": string | null,"id": string,"labels": Json | null,"provider": string,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"stage": string,"subject_id": string,"subject_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string | null,"id"?: string,"labels"?: Json | null,"provider": string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"stage": string,"subject_id": string,"subject_type": string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string | null,"id"?: string,"labels"?: Json | null,"provider"?: string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"stage"?: string,"subject_id"?: string,"subject_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "moderation_events_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_minor": number,"created_at": string | null,"creator_id": string | null,"currency": string,"fan_id": string,"id": string,"product_id": string | null,"provider": string,"provider_ref": string,"status": string,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"created_at"?: string | null,"creator_id"?: string | null,"currency": string,"fan_id": string,"id"?: string,"product_id"?: string | null,"provider": string,"provider_ref": string,"status": string,"updated_at"?: string | null
                  }
                  Update: {
                    "amount_minor"?: number,"created_at"?: string | null,"creator_id"?: string | null,"currency"?: string,"fan_id"?: string,"id"?: string,"product_id"?: string | null,"provider"?: string,"provider_ref"?: string,"status"?: string,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    },{
      foreignKeyName: "payments_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"pending_removals": {
                  Row: {
                    "attempts": number,"created_at": string,"done_at": string | null,"id": number,"last_error": string | null,"provider": string,"ref": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"done_at"?: string | null,"id"?: never,"last_error"?: string | null,"provider": string,"ref": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"done_at"?: string | null,"id"?: never,"last_error"?: string | null,"provider"?: string,"ref"?: string
                  }
                  Relationships: [
                    
                  ]
                },"persona_sources": {
                  Row: {
                    "content": string,"created_at": string | null,"creator_id": string,"embedding": string | null,"excluded": boolean | null,"external_id": string | null,"id": string,"is_style_example": boolean | null,"posted_at": string | null,"source": string,"title": string | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"created_at"?: string | null,"creator_id": string,"embedding"?: string | null,"excluded"?: boolean | null,"external_id"?: string | null,"id"?: string,"is_style_example"?: boolean | null,"posted_at"?: string | null,"source": string,"title"?: string | null,"updated_at"?: string | null
                  }
                  Update: {
                    "content"?: string,"created_at"?: string | null,"creator_id"?: string,"embedding"?: string | null,"excluded"?: boolean | null,"external_id"?: string | null,"id"?: string,"is_style_example"?: boolean | null,"posted_at"?: string | null,"source"?: string,"title"?: string | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "persona_sources_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "persona_sources_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    }
                  ]
                },"products": {
                  Row: {
                    "created_at": string | null,"creator_id": string | null,"credits": number | null,"currency": string,"iap_product_id": string | null,"id": string,"interval": string | null,"is_active": boolean | null,"kind": string,"name": string,"price_minor": number,"stripe_price_id": string | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"creator_id"?: string | null,"credits"?: number | null,"currency": string,"iap_product_id"?: string | null,"id"?: string,"interval"?: string | null,"is_active"?: boolean | null,"kind": string,"name": string,"price_minor": number,"stripe_price_id"?: string | null,"updated_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"creator_id"?: string | null,"credits"?: number | null,"currency"?: string,"iap_product_id"?: string | null,"id"?: string,"interval"?: string | null,"is_active"?: boolean | null,"kind"?: string,"name"?: string,"price_minor"?: number,"stripe_price_id"?: string | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "age_verified_at": string | null,"avatar_url": string | null,"created_at": string | null,"date_of_birth": string | null,"display_name": string,"id": string,"is_suspended": boolean | null,"locale": string | null,"phone_e164": string | null,"phone_verified_at": string | null,"role": Database["public"]['Enums']["user_role"],"timezone": string,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "age_verified_at"?: string | null,"avatar_url"?: string | null,"created_at"?: string | null,"date_of_birth"?: string | null,"display_name": string,"id": string,"is_suspended"?: boolean | null,"locale"?: string | null,"phone_e164"?: string | null,"phone_verified_at"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"timezone"?: string,"updated_at"?: string | null
                  }
                  Update: {
                    "age_verified_at"?: string | null,"avatar_url"?: string | null,"created_at"?: string | null,"date_of_birth"?: string | null,"display_name"?: string,"id"?: string,"is_suspended"?: boolean | null,"locale"?: string | null,"phone_e164"?: string | null,"phone_verified_at"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"timezone"?: string,"updated_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"publish_requests": {
                  Row: {
                    "authorization_path": string | null,"created_at": string,"creator_id": string,"id": string,"id_document_path": string | null,"legal_name": string,"permissions": NonNullable<Json>,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "authorization_path"?: string | null,"created_at"?: string,"creator_id": string,"id"?: string,"id_document_path"?: string | null,"legal_name": string,"permissions": NonNullable<Json>,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string
                  }
                  Update: {
                    "authorization_path"?: string | null,"created_at"?: string,"creator_id"?: string,"id"?: string,"id_document_path"?: string | null,"legal_name"?: string,"permissions"?: NonNullable<Json>,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "publish_requests_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publish_requests_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    },{
      foreignKeyName: "publish_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "created_at": string | null,"details": string | null,"id": string,"reason": string,"reporter_id": string | null,"resolution_note": string | null,"resolved_at": string | null,"resolved_by": string | null,"status": string | null,"subject_id": string,"subject_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"details"?: string | null,"id"?: string,"reason": string,"reporter_id"?: string | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: string | null,"subject_id": string,"subject_type": string
                  }
                  Update: {
                    "created_at"?: string | null,"details"?: string | null,"id"?: string,"reason"?: string,"reporter_id"?: string | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: string | null,"subject_id"?: string,"subject_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"scene_catalog": {
                  Row: {
                    "created_at": string | null,"id": string,"is_active": boolean | null,"label": string,"prompt_template": string,"slug": string,"time_of_day": (string)[] | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"id"?: string,"is_active"?: boolean | null,"label": string,"prompt_template": string,"slug": string,"time_of_day"?: (string)[] | null,"updated_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"id"?: string,"is_active"?: boolean | null,"label"?: string,"prompt_template"?: string,"slug"?: string,"time_of_day"?: (string)[] | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"social_connections": {
                  Row: {
                    "access_token_encrypted": string | null,"created_at": string | null,"creator_id": string,"external_user_id": string | null,"id": string,"last_synced_at": string | null,"method": string,"platform": string,"refresh_token_encrypted": string | null,"status": string | null,"token_expires_at": string | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token_encrypted"?: string | null,"created_at"?: string | null,"creator_id": string,"external_user_id"?: string | null,"id"?: string,"last_synced_at"?: string | null,"method": string,"platform": string,"refresh_token_encrypted"?: string | null,"status"?: string | null,"token_expires_at"?: string | null,"updated_at"?: string | null
                  }
                  Update: {
                    "access_token_encrypted"?: string | null,"created_at"?: string | null,"creator_id"?: string,"external_user_id"?: string | null,"id"?: string,"last_synced_at"?: string | null,"method"?: string,"platform"?: string,"refresh_token_encrypted"?: string | null,"status"?: string | null,"token_expires_at"?: string | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "social_connections_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "social_connections_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    }
                  ]
                },"spending_limits": {
                  Row: {
                    "fan_id": string,"monthly_minor": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fan_id": string,"monthly_minor": number,"updated_at"?: string
                  }
                  Update: {
                    "fan_id"?: string,"monthly_minor"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "spending_limits_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "created_at": string | null,"creator_id": string,"current_period_end": string | null,"fan_id": string,"id": string,"provider": string,"provider_subscription_id": string,"status": string,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"creator_id": string,"current_period_end"?: string | null,"fan_id": string,"id"?: string,"provider": string,"provider_subscription_id": string,"status": string,"updated_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"creator_id"?: string,"current_period_end"?: string | null,"fan_id"?: string,"id"?: string,"provider"?: string,"provider_subscription_id"?: string,"status"?: string,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    },{
      foreignKeyName: "subscriptions_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"twins": {
                  Row: {
                    "admin_hold_at": string | null,"allowed_scene_ids": (string)[] | null,"approved_topics": (string)[],"created_at": string | null,"creator_id": string,"free_messages_for_new_fans": number | null,"held_from_status": string | null,"id": string,"image_lora_trigger": string | null,"image_lora_url": string | null,"languages": (string)[] | null,"paused_at": string | null,"persona": NonNullable<Json>,"persona_version": number,"published_at": string | null,"status": string,"system_prompt": string | null,"topics_to_avoid": (string)[] | null,"updated_at": string | null,"voice_id": string | null,"voice_provider": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_hold_at"?: string | null,"allowed_scene_ids"?: (string)[] | null,"approved_topics"?: (string)[],"created_at"?: string | null,"creator_id": string,"free_messages_for_new_fans"?: number | null,"held_from_status"?: string | null,"id"?: string,"image_lora_trigger"?: string | null,"image_lora_url"?: string | null,"languages"?: (string)[] | null,"paused_at"?: string | null,"persona"?: NonNullable<Json>,"persona_version"?: number,"published_at"?: string | null,"status"?: string,"system_prompt"?: string | null,"topics_to_avoid"?: (string)[] | null,"updated_at"?: string | null,"voice_id"?: string | null,"voice_provider"?: string | null
                  }
                  Update: {
                    "admin_hold_at"?: string | null,"allowed_scene_ids"?: (string)[] | null,"approved_topics"?: (string)[],"created_at"?: string | null,"creator_id"?: string,"free_messages_for_new_fans"?: number | null,"held_from_status"?: string | null,"id"?: string,"image_lora_trigger"?: string | null,"image_lora_url"?: string | null,"languages"?: (string)[] | null,"paused_at"?: string | null,"persona"?: NonNullable<Json>,"persona_version"?: number,"published_at"?: string | null,"status"?: string,"system_prompt"?: string | null,"topics_to_avoid"?: (string)[] | null,"updated_at"?: string | null,"voice_id"?: string | null,"voice_provider"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "twins_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: true
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "twins_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: true
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    }
                  ]
                },"voice_phrase_challenges": {
                  Row: {
                    "created_at": string | null,"creator_id": string,"expires_at": string,"id": string,"locale": string,"phrase": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"creator_id": string,"expires_at": string,"id"?: string,"locale"?: string,"phrase": string,"used_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"creator_id"?: string,"expires_at"?: string,"id"?: string,"locale"?: string,"phrase"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "voice_phrase_challenges_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_phrase_challenges_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "public_creators"
      referencedColumns: ["creator_id"]
    }
                  ]
                }
          }
          Views: {
            "credit_balances": {
                  Row: {
                    "balance": number | null,"fan_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "credit_ledger_fan_id_fkey"
      columns: ["fan_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"public_creators": {
                  Row: {
                    "avatar_url": string | null,"bio": string | null,"category": string | null,"chat_ready": boolean | null,"creator_id": string,"display_name": string | null,"followers": number | null,"handle": string,"image_ready": boolean | null,"languages": (string)[] | null,"likes": number | null,"published_at": string | null,"voice_ready": boolean | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_assert":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"admin_audit":
{ Args: { "p_action": string,"p_id": string,"p_meta"?: Json,"p_type": string }; Returns: undefined
                           },
"admin_chats_waiting":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"admin_hold_twin":
{ Args: { "p_twin": string }; Returns: boolean
                           },
"admin_list_chats":
{ Args: { "p_id"?: string,"p_limit"?: number,"p_offset"?: number,"p_q"?: string,"p_waiting"?: boolean }; Returns: {
              "ai_answers": boolean,"ai_paused_reason": string,"ai_status": string,"created_at": string,"creator_handle": string,"creator_name": string,"creator_profile_id": string,"fan_email": string,"fan_id": string,"fan_last_read_at": string,"fan_name": string,"id": string,"last_message_at": string,"last_sent_read": boolean,"messages": number,"total": number,"unread": number,"waiting": boolean
            }[]
                           },
"admin_list_users":
{ Args: { "p_id"?: string,"p_limit"?: number,"p_offset"?: number,"p_q"?: string,"p_role": Database["public"]['Enums']["user_role"] }; Returns: {
              "age_verified_at": string,"created_at": string,"creator_id": string,"date_of_birth": string,"display_name": string,"email": string,"handle": string,"id": string,"is_suspended": boolean,"last_sign_in_at": string,"locale": string,"role": Database["public"]['Enums']["user_role"],"timezone": string,"total": number,"twin_id": string,"twin_status": string,"verification_status": string
            }[]
                           },
"admin_open_chat":
{ Args: { "p_conversation": string,"p_limit"?: number }; Returns: {
              "attachment_mime": string,"attachment_path": string,"content": string,"created_at": string,"id": string,"kind": string,"media_id": string,"moderation_status": string,"sender": string
            }[]
                           },
"admin_open_file":
{ Args: { "p_id": string,"p_kind": string }; Returns: {
              "bucket": string,"path": string
            }[]
                           },
"admin_overview":
{ Args: { "p_tz"?: string }; Returns: Json
                           },
"admin_pause_twin":
{ Args: { "p_reason": string,"p_twin": string }; Returns: undefined
                           },
"admin_reason":
{ Args: { "p_reason": string }; Returns: string
                           },
"admin_record_sign_in":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"admin_resume_twin":
{ Args: { "p_reason": string,"p_twin": string }; Returns: undefined
                           },
"admin_reveal_message":
{ Args: { "p_message": string }; Returns: {
              "content": string,"created_at": string,"kind": string,"sender": string
            }[]
                           },
"admin_review_moderation":
{ Args: { "p_event": string,"p_note": string }; Returns: undefined
                           },
"admin_review_publish":
{ Args: { "p_decision": string,"p_reason": string,"p_request": string }; Returns: undefined
                           },
"admin_review_verification":
{ Args: { "p_creator": string,"p_decision": string,"p_reason": string }; Returns: undefined
                           },
"admin_send_message":
{ Args: { "p_content"?: string,"p_conversation": string,"p_mime"?: string,"p_path"?: string }; Returns: string
                           },
"admin_set_chat_ai":
{ Args: { "p_conversation": string,"p_on": boolean }; Returns: undefined
                           },
"admin_set_scene_active":
{ Args: { "p_active": boolean,"p_scene": string }; Returns: undefined
                           },
"admin_set_suspended":
{ Args: { "p_reason": string,"p_suspend": boolean,"p_user": string }; Returns: undefined
                           },
"admin_start_chat":
{ Args: { "p_creator": string,"p_email": string }; Returns: string
                           },
"admin_update_report":
{ Args: { "p_note": string,"p_report": string,"p_status": string }; Returns: undefined
                           },
"advance_calls":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"ai_lost_turns":
{ Args: Record<PropertyKey, never>; Returns: {
              "conversation_id": string,"message_id": string
            }[]
                           },
"ai_turn_is_current":
{ Args: { "p_conversation": string,"p_for": string,"p_part": number }; Returns: boolean
                           },
"ai_turn_progress":
{ Args: { "p_conversation": string,"p_for": string,"p_part": number,"p_typing": boolean }; Returns: boolean
                           },
"call_blocker":
{ Args: { "p_creator": string,"p_fan": string,"p_test": boolean }; Returns: string
                           },
"call_step":
{ Args: { "p_call": string,"p_cost": number,"p_fan": string,"p_step": string,"p_test": boolean }; Returns: string
                           },
"can_read_team_media":
{ Args: { "p_name": string }; Returns: boolean
                           },
"chat_ai_answers":
{ Args: { "p_conversation": string }; Returns: boolean
                           },
"chat_identity":
{ Args: { "p_creator": string }; Returns: {
              "approved_topics": (string)[],"build_id": string,"creator_id": string,"languages": (string)[],"name": string,"personality": Json,"sources": Json,"topics_to_avoid": (string)[]
            }[]
                           },
"chat_is_waiting":
{ Args: { "p_conversation": string }; Returns: boolean
                           },
"check_purchase":
{ Args: { "p_daily_max": number,"p_fan": string,"p_monthly_max": number,"p_product": string }; Returns: {
              "created_at": string | null,
"creator_id": string | null,
"credits": number | null,
"currency": string,
"iap_product_id": string | null,
"id": string,
"interval": string | null,
"is_active": boolean | null,
"kind": string,
"name": string,
"price_minor": number,
"stripe_price_id": string | null,
"updated_at": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "products"
        isOneToOne: true
        isSetofReturn: false
      } },
"claim_due_calls":
{ Args: { "p_cost": number,"p_test": boolean }; Returns: {
              "call_id": string,"conversation_id": string,"creator_id": string,"due_at": string,"fan_id": string,"lang": string,"topic": string,"voice_id": string
            }[]
                           },
"creator_allows":
{ Args: { "p_creator": string,"p_scope": string }; Returns: boolean
                           },
"creator_list_chats":
{ Args: Record<PropertyKey, never>; Returns: {
              "fan_name": string,"id": string,"last_content": string,"last_kind": string,"last_message_at": string,"last_sender": string,"messages": number
            }[]
                           },
"creator_may_see":
{ Args: { "m": Omit<Database["public"]['Tables']["messages"]['Row'], Database["public"]['Tables']["messages"]['ComputedFields']>,"p_from": string }; Returns: boolean
                           },
"creator_open_chat":
{ Args: { "p_conversation": string }; Returns: {
              "content": string,"created_at": string,"id": string,"kind": string,"sender": string
            }[]
                           },
"credit_balance":
{ Args: { "p_fan": string }; Returns: number
                           },
"current_creator_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"delete_alarm":
{ Args: { "p_alarm": string,"p_fan": string }; Returns: boolean
                           },
"fail_lost_media":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"fail_media":
{ Args: { "p_error": string,"p_media": string }; Returns: undefined
                           },
"finish_identity_build":
{ Args: { "p_build": string,"p_ref": string,"p_result": Json }; Returns: boolean
                           },
"finish_media":
{ Args: { "p_cost"?: number,"p_fan_similarity"?: number,"p_manifest"?: string,"p_media": string,"p_path": string,"p_prompt"?: string,"p_similarity"?: number }; Returns: boolean
                           },
"identity_allowed":
{ Args: { "p_creator": string,"p_system": string }; Returns: boolean
                           },
"identity_ready":
{ Args: { "p_creator": string,"p_system": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"latest_consent":
{ Args: { "p_profile": string,"p_type": string }; Returns: boolean
                           },
"limit_value":
{ Args: { "p_amount": number,"p_currency": string }; Returns: number
                           },
"mark_chat_read":
{ Args: { "p_conversation": string }; Returns: undefined
                           },
"my_conversations":
{ Args: Record<PropertyKey, never>; Returns: {
              "ai_answers": boolean,"avatar_url": string,"creator_id": string,"creator_name": string,"id": string,"last_content": string,"last_kind": string,"last_message_at": string,"last_sender": string,"shared": boolean,"sharing_decided": boolean,"team_last_read_at": string,"unread": number
            }[]
                           },
"my_creator_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_ringing_call":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_url": string,"creator_id": string,"creator_name": string,"due_at": string,"id": string,"snoozes_left": number
            }[]
                           },
"next_alarm":
{ Args: { "p_after": string,"p_days": (number)[],"p_time": string,"p_tz": string }; Returns: string
                           },
"owns_relationship":
{ Args: { "rel_id": string }; Returns: boolean
                           },
"photo_options":
{ Args: { "p_creator": string,"p_daily_limit": number,"p_fan": string }; Returns: {
              "has_selfie": boolean,"left_today": number,"photos": boolean,"situations": boolean,"together": boolean
            }[]
                           },
"queue_build_removal":
{ Args: { "b": Omit<Database["public"]['Tables']["identity_builds"]['Row'], Database["public"]['Tables']["identity_builds"]['ComputedFields']> }; Returns: undefined
                           },
"record_purchase":
{ Args: { "p_fan": string,"p_product": string,"p_provider": string,"p_ref": string }; Returns: number
                           },
"request_photo":
{ Args: { "p_creator": string,"p_daily_limit": number,"p_fan": string,"p_scene": string,"p_situation"?: string,"p_together"?: boolean }; Returns: {
              "lora_url": string,"media_id": string,"scene_prompt": string,"selfie_path": string,"trigger_word": string
            }[]
                           },
"request_publish":
{ Args: { "p_authorization": string,"p_creator": string,"p_id_document": string,"p_legal_name": string }; Returns: string
                           },
"request_voice":
{ Args: { "p_daily_limit": number,"p_fan": string,"p_message": string }; Returns: {
              "media_id": string,"ready_path": string,"text_to_say": string,"voice_id": string
            }[]
                           },
"revoke_photos_together":
{ Args: { "p_creator": string,"p_fan": string }; Returns: undefined
                           },
"save_ai_message":
{ Args: { "p_action": string,"p_content": string,"p_conversation": string,"p_for": string,"p_labels": Json,"p_more": boolean,"p_part": number,"p_provider": string,"p_tokens_in"?: number,"p_tokens_out"?: number }; Returns: string
                           },
"save_alarm":
{ Args: { "p_active": boolean,"p_alarm": string,"p_cost": number,"p_creator": string,"p_days": (number)[],"p_fan": string,"p_lang": string,"p_test": boolean,"p_time": string,"p_topic": string,"p_tz": string }; Returns: string
                           },
"save_call_content":
{ Args: { "p_call": string,"p_greeting": string,"p_greeting_path": string,"p_intro": string,"p_intro_path": string,"p_test": boolean }; Returns: boolean
                           },
"save_fan_message":
{ Args: { "p_action": string,"p_content": string,"p_conversation": string,"p_crisis_reply"?: string,"p_labels": Json,"p_provider": string,"p_status": string }; Returns: string
                           },
"save_fan_selfie":
{ Args: { "p_checked_by": string,"p_fan": string,"p_path": string }; Returns: undefined
                           },
"set_chat_sharing":
{ Args: { "p_conversation": string,"p_share": boolean,"p_version": string }; Returns: undefined
                           },
"start_chat":
{ Args: { "p_creator": string }; Returns: string
                           },
"start_identity_build":
{ Args: { "p_creator": string,"p_provider": string,"p_sources": (string)[],"p_system": string }; Returns: string
                           },
"touch_media_message":
{ Args: { "p_media": string }; Returns: undefined
                           }
          }
          Enums: {
            "message_kind": "text"|"voice_note"|"image"|"call_event"|"disclosure","message_sender": "fan"|"twin"|"creator"|"system"|"team","user_role": "fan"|"creator"|"admin"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "message_kind": ["text", "voice_note", "image", "call_event", "disclosure"],"message_sender": ["fan", "twin", "creator", "system", "team"],"user_role": ["fan", "creator", "admin"]
          }
        }
} as const
