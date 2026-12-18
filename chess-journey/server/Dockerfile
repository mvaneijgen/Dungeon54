FROM node:24-alpine
WORKDIR /app/server
COPY server/index.mjs ./
COPY dist/journey-validation.mjs dist/journey-chapters.mjs dist/notebook-record.mjs /app/dist/
COPY dist/lesson-courses.mjs dist/lesson-validation.mjs /app/dist/
COPY dist/coached-path.mjs dist/coached-content.mjs dist/journey-reply.mjs dist/rules.mjs /app/dist/
COPY dist/coached-openings.mjs dist/coached-plans.mjs dist/coached-endgames.mjs dist/coached-tactics.mjs /app/dist/
COPY dist/vendor/chess-1.4.0.mjs dist/vendor/chess-LICENSE.txt /app/dist/vendor/
RUN mkdir /data && chown node:node /data
USER node
ENV NODE_ENV=production
CMD ["node", "index.mjs"]
