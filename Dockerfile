FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html estilo.css icone.svg /usr/share/nginx/html/
COPY fontes /usr/share/nginx/html/fontes
COPY js /usr/share/nginx/html/js
COPY song /usr/share/nginx/html/song
EXPOSE 80
