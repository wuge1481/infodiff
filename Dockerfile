FROM node:22-bookworm-slim
WORKDIR /opt/infodiff
COPY *.mjs package.json LICENSE ./
COPY site ./site
RUN node validate.mjs && mkdir /state && chown node:node /state
USER node
ENV INFODIFF_HOST=0.0.0.0 INFODIFF_PORT=8787 INFODIFF_HOME=/state
EXPOSE 8787
HEALTHCHECK --interval=60s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node","-e","fetch('http://127.0.0.1:8787/data/meta.json').then(r=>r.json()).then(m=>{if(!m.updatedAt)process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node", "self-host.mjs", "start"]
