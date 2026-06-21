import requests
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template
from bs4 import BeautifulSoup
import re

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def clean_text(text):
    # Remove extra whitespaces
    text = re.sub(r'\s+', ' ', text)
    return text.strip()

def parse_release_notes():
    try:
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
    except Exception as e:
        # Fallback or error return
        return {"error": f"Failed to fetch feed: {str(e)}"}

    try:
        # Atom feed namespace
        namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
        root = ET.fromstring(response.content)
        
        entries = []
        entry_id_counter = 0
        
        for entry in root.findall('atom:entry', namespaces):
            title = entry.find('atom:title', namespaces)
            date_str = title.text if title is not None else "Unknown Date"
            
            link_elem = entry.find("atom:link[@rel='alternate']", namespaces)
            if link_elem is None:
                link_elem = entry.find("atom:link", namespaces)
            link = link_elem.attrib.get('href', '') if link_elem is not None else ''
            
            content_elem = entry.find('atom:content', namespaces)
            if content_elem is None or content_elem.text is None:
                continue
                
            content_html = content_elem.text
            soup = BeautifulSoup(content_html, 'html.parser')
            
            # Parse individual items in the content
            # Google Cloud feeds usually group multiple updates under <h3> tags
            current_type = "Update"
            current_elems = []
            entry_items = []
            
            for child in soup.contents:
                # NavigableString vs Tag
                if child.name == 'h3':
                    if current_elems:
                        # Process previous chunk
                        item_html = "".join([str(e) for e in current_elems])
                        # Replace relative links with absolute links for docs
                        item_soup = BeautifulSoup(item_html, 'html.parser')
                        for a in item_soup.find_all('a', href=True):
                            if a['href'].startswith('/'):
                                a['href'] = 'https://docs.cloud.google.com' + a['href']
                                
                        item_text = item_soup.get_text(separator=' ').strip()
                        item_text = clean_text(item_text)
                        
                        if item_text:
                            entry_id_counter += 1
                            entry_items.append({
                                'id': f"note-{entry_id_counter}",
                                'type': current_type,
                                'html': str(item_soup),
                                'text': item_text
                            })
                        current_elems = []
                    current_type = child.get_text().strip()
                else:
                    current_elems.append(child)
            
            # Flush last elements
            if current_elems:
                item_html = "".join([str(e) for e in current_elems])
                item_soup = BeautifulSoup(item_html, 'html.parser')
                for a in item_soup.find_all('a', href=True):
                    if a['href'].startswith('/'):
                        a['href'] = 'https://docs.cloud.google.com' + a['href']
                        
                item_text = item_soup.get_text(separator=' ').strip()
                item_text = clean_text(item_text)
                
                if item_text:
                    entry_id_counter += 1
                    entry_items.append({
                        'id': f"note-{entry_id_counter}",
                        'type': current_type,
                        'html': str(item_soup),
                        'text': item_text
                    })
            
            # If no <h3> was present, then the whole content is one update
            if not entry_items and content_html.strip():
                item_soup = BeautifulSoup(content_html, 'html.parser')
                for a in item_soup.find_all('a', href=True):
                    if a['href'].startswith('/'):
                        a['href'] = 'https://docs.cloud.google.com' + a['href']
                item_text = clean_text(item_soup.get_text(separator=' '))
                if item_text:
                    entry_id_counter += 1
                    entry_items.append({
                        'id': f"note-{entry_id_counter}",
                        'type': "Update",
                        'html': str(item_soup),
                        'text': item_text
                    })
                    
            for item in entry_items:
                entries.append({
                    'id': item['id'],
                    'date': date_str,
                    'type': item['type'],
                    'html': item['html'],
                    'text': item['text'],
                    'link': link
                })
                
        return {"notes": entries}
        
    except Exception as e:
        return {"error": f"Failed to parse feed content: {str(e)}"}

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    data = parse_release_notes()
    if "error" in data:
        return jsonify(data), 500
    return jsonify(data)

if __name__ == '__main__':
    app.run(debug=True, port=5001)
