FROM python:3.13-slim
WORKDIR /app
RUN groupadd -g 10001 web && useradd -u 10001 -g web -M -s /usr/sbin/nologin web && mkdir /data && chown web:web /data
COPY site/ ./site/
COPY server.py ./server.py
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 LEADS_DB=/data/leads.sqlite3 PORT=8080
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=4s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/health', timeout=3)"
CMD ["python", "server.py"]
