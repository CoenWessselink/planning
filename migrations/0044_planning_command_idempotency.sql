-- A successful explicit command is committed with its audit receipt atomically.
CREATE UNIQUE INDEX cws_dayplanning_command_once ON audit_log(tenant_id,entity_id)
WHERE action='dayplanning_command';
