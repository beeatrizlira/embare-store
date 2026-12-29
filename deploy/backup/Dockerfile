FROM rclone/rclone:1.69 AS rclone

FROM postgres:16-alpine
COPY --from=rclone /usr/local/bin/rclone /usr/local/bin/rclone
COPY deploy/backup/r2-env.sh deploy/backup/backup.sh deploy/backup/restore.sh deploy/backup/schedule.sh /usr/local/bin/
USER postgres
ENTRYPOINT ["schedule.sh"]
